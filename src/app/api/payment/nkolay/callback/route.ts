import { NextResponse, after, type NextRequest } from "next/server";

import { Prisma } from "@/generated/prisma/client";

import { notifyOrderStatusChanged } from "@/lib/email/order-notifications";
import { notifyNewOrderTelegram } from "@/lib/notify/order-notifications";
import { buildCallbackHash, isPaymentSuccessful, safeEqual } from "@/lib/nkolay/hash";
import { getNkolayConfig } from "@/lib/nkolay/config";
import { prisma } from "@/lib/prisma";
import { resolvePublicBaseUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

// Kart bilgisi içermeyen, loglanması güvenli alanlar.
const LOG_SAFE_FIELDS = [
  "RESPONSE_CODE",
  "RESPONSE_DATA",
  "REFERENCE_CODE",
  "CLIENT_REFERENCE_CODE",
  "TRANSACTION_AMOUNT",
  "ERROR_CODE",
] as const;

function redirectTo(request: NextRequest, path: string): NextResponse {
  // Nginx arkasında `nextUrl.origin` iç adres (localhost:4070) dönebildiği
  // için yönlendirme her zaman public adres üzerinden yapılır.
  return NextResponse.redirect(new URL(path, resolvePublicBaseUrl(request)), 303);
}

type OrderRef = { orderNumber: string; accessToken: string };

/**
 * Sipariş sonuç sayfası adresi. Sayfalar sıralı sipariş numarası yerine
 * tahmin edilemez `accessToken` ile yetkilendirilir.
 */
function orderResultPath(
  order: OrderRef,
  success: boolean,
  paymentSuccess = false,
): string {
  const params = new URLSearchParams({
    order: order.orderNumber,
    token: order.accessToken,
  });
  if (paymentSuccess) params.set("payment", "success");
  return `${success ? "/siparis/basarili" : "/siparis/basarisiz"}?${params.toString()}`;
}

/**
 * Nkolay alan adlarını büyük/küçük harf duyarsız okur.
 *
 * Banka aynı kavramı farklı yazımlarla döndürüyor: ör. hash alanı
 * `hashDatav2` (küçük v2) olarak gelirken dokümanda `hashDataV2` yazıyor.
 * Bu yüzden alanlar normalize edilerek aranır.
 */
function createFieldReader(payload: Record<string, string>) {
  const normalized = new Map<string, string>();
  for (const [key, value] of Object.entries(payload)) {
    normalized.set(key.trim().toLowerCase(), value);
  }
  return (...names: string[]): string => {
    for (const name of names) {
      const value = normalized.get(name.toLowerCase());
      if (value !== undefined) return value;
    }
    return "";
  };
}

/**
 * Nkolay ortak ödeme sayfası dönüşü. successUrl ve failUrl aynı adrese POST
 * edilir; hangi sonucun geldiği yalnızca gövdedeki alanlardan belirlenir
 * (URL parametresine güvenilmez).
 *
 * Cross-site POST olduğu için oturum çerezi gelmez — bu route kullanıcı
 * kimliğine dayanmaz, siparişi CLIENT_REFERENCE_CODE üzerinden bulur.
 */
export async function POST(request: NextRequest) {
  let payload: Record<string, string>;
  try {
    const form = await request.formData();
    payload = Object.fromEntries(
      [...form.entries()].map(([key, value]) => [key, String(value)]),
    );
  } catch {
    return redirectTo(request, "/siparis/basarisiz?reason=invalid_request");
  }

  const readField = createFieldReader(payload);
  const clientRefCode = readField("CLIENT_REFERENCE_CODE", "CLIENT_REFERENCE").trim();
  // Bazı yanıtlarda sipariş referansı `clientRefCode` adıyla döner.
  const orderNumberHint = readField("clientRefCode").trim();

  if (!clientRefCode && !orderNumberHint) {
    console.error("Nkolay callback: CLIENT_REFERENCE_CODE eksik.");
    return redirectTo(request, "/siparis/basarisiz?reason=missing_reference");
  }

  const payment = await prisma.payment.findFirst({
    where: clientRefCode
      ? { clientRefCode }
      : { clientRefCode: orderNumberHint },
    include: {
      order: {
        select: { orderNumber: true, accessToken: true, total: true, status: true },
      },
    },
  });

  if (!payment) {
    console.error("Nkolay callback: ödeme kaydı bulunamadı.", {
      clientRefCode,
      orderNumberHint,
    });
    return redirectTo(request, "/siparis/basarisiz?reason=unknown_payment");
  }

  // 1) İmza doğrulaması — başarısızsa siparişe DOKUNMA.
  let hashValid = false;
  try {
    const config = await getNkolayConfig();
    const expected = buildCallbackHash({
      MERCHANT_NO: readField("MERCHANT_NO"),
      REFERENCE_CODE: readField("REFERENCE_CODE", "ReferenceCode"),
      AUTH_CODE: readField("AUTH_CODE"),
      RESPONSE_CODE: readField("RESPONSE_CODE"),
      USE_3D: readField("USE_3D"),
      RND: readField("RND"),
      INSTALLMENT: readField("INSTALLMENT"),
      AUTHORIZATION_AMOUNT: readField("AUTHORIZATION_AMOUNT"),
      CURRENCY_CODE: readField("CURRENCY_CODE"),
      secretKey: config.secretKey,
    });
    // Banka `hashDatav2` (küçük v2), doküman `hashDataV2` yazıyor.
    const received = readField("hashDataV2", "hashDatav2", "HASHDATAV2");
    hashValid = received !== "" && safeEqual(expected, received);
  } catch (error) {
    console.error("Nkolay callback: hash doğrulaması yapılamadı.", error);
    hashValid = false;
  }

  const safeLog: Record<string, string> = {};
  for (const field of LOG_SAFE_FIELDS) {
    const value = readField(field);
    if (value) safeLog[field] = value;
  }
  safeLog.hashValid = String(hashValid);

  if (!hashValid) {
    console.error("Nkolay callback: geçersiz imza, işlem reddedildi.", {
      ...safeLog,
      clientRefCode: payment.clientRefCode,
    });

    // İmza geçersizken ödeme kaydı DEĞİŞTİRİLMEZ: aksi halde `clientRefCode`'yu
    // bilen biri sahte bir istekle gerçek ödemeyi FAILED'a çekip bankanın
    // başarılı callback'inin işlenmesini engelleyebilirdi.
    return redirectTo(request, orderResultPath(payment.order, false));
  }

  // Tekrar gönderilen callback (idempotency): imza doğrulandıktan SONRA,
  // mevcut sonuç döndürülür. İmza kontrolü atlanmaz.
  if (payment.status !== "PENDING") {
    return payment.status === "PAID"
      ? redirectTo(request, orderResultPath(payment.order, true, true))
      : redirectTo(request, orderResultPath(payment.order, false));
  }

  // 2) Sonuç kontrolü: RESPONSE_CODE=2 ve geçerli AUTH_CODE.
  const successful = isPaymentSuccessful({
    RESPONSE_CODE: readField("RESPONSE_CODE"),
    AUTH_CODE: readField("AUTH_CODE"),
  });

  if (!successful) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        failReason:
          readField("RESPONSE_DATA", "ErrorMessage").slice(0, 500) || "payment_declined",
        callbackRaw: payload as Prisma.InputJsonValue,
      },
    });

    console.warn("Nkolay callback: ödeme başarısız.", {
      ...safeLog,
      clientRefCode: payment.clientRefCode,
    });

    return redirectTo(request, orderResultPath(payment.order, false));
  }

  // 3) Tutar doğrulaması: çekilen tutar sipariş tutarından az olamaz.
  const authorizedAmount = Number(readField("AUTHORIZATION_AMOUNT") || "0");
  const expectedAmount = Number(payment.amount);
  if (!Number.isFinite(authorizedAmount) || authorizedAmount + 0.001 < expectedAmount) {
    console.error("Nkolay callback: tutar uyuşmazlığı.", {
      ...safeLog,
      clientRefCode: payment.clientRefCode,
      authorizedAmount,
      expectedAmount,
    });

    await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        failReason: "amount_mismatch",
        callbackRaw: payload as Prisma.InputJsonValue,
      },
    });

    return redirectTo(request, orderResultPath(payment.order, false));
  }

  // 4) Banka işlem referansı tek kullanımlıktır. İmza `clientRefCode`'yu
  // kapsamadığı için, ele geçirilmiş bir başarılı callback'in başka bir
  // siparişe (daha düşük tutarlı) tekrar uygulanmasını burada engelleriz.
  const bankReferenceCode = readField("REFERENCE_CODE", "ReferenceCode").trim();
  if (bankReferenceCode) {
    const reused = await prisma.payment.findFirst({
      where: { referenceCode: bankReferenceCode, id: { not: payment.id } },
      select: { id: true },
    });
    if (reused) {
      console.error("Nkolay callback: banka referansı başka bir ödemede kullanılmış.", {
        ...safeLog,
        clientRefCode: payment.clientRefCode,
      });

      // Kayıt DEĞİŞTİRİLMEZ. Referansı bilen biri, geçerli imzalı eski bir
      // callback'i başka bir siparişe yönlendirip o siparişin ödemesini
      // kalıcı olarak FAILED'a düşürebileceği için sadece reddediyoruz.
      return redirectTo(request, orderResultPath(payment.order, false));
    }
  }

  // 5) Idempotent geçiş: yalnızca PENDING → PAID.
  const paidAt = new Date();
  const installment = Number(readField("INSTALLMENT") || "");

  let paymentUpdate: { count: number };
  try {
    paymentUpdate = await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "PAID",
        referenceCode: bankReferenceCode || null,
        authCode: readField("AUTH_CODE") || null,
        transactionId: readField("TRANSACTION_ID") || null,
        installment: Number.isFinite(installment) && installment > 0 ? installment : null,
        paidAt,
        callbackRaw: payload as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    // Eşzamanlı iki callback: referans tekil indeksine takıldıysa ödeme
    // onaylanmaz. (P2002 = unique constraint violation)
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: unknown }).code
        : undefined;
    console.error("Nkolay callback: ödeme PAID olarak yazılamadı.", {
      ...safeLog,
      clientRefCode: payment.clientRefCode,
      code,
    });
    return redirectTo(request, orderResultPath(payment.order, false));
  }

  // Başka bir istek aynı ödemeyi zaten işlediyse çift bildirim gönderme.
  if (paymentUpdate.count === 0) {
    return redirectTo(request, orderResultPath(payment.order, true, true));
  }

  const orderUpdate = await prisma.order.updateMany({
    where: { id: payment.orderId, status: "PENDING" },
    data: { status: "PAID", paidAt },
  });

  if (orderUpdate.count > 0) {
    // PAID e-postası OrderEmail unique anahtarıyla bir kez gönderilir.
    after(() => notifyOrderStatusChanged(payment.orderId, "PAID"));
    after(() => notifyNewOrderTelegram(payment.orderId));
  }

  console.log("Nkolay callback: ödeme onaylandı.", {
    ...safeLog,
    clientRefCode: payment.clientRefCode,
  });

  return redirectTo(request, orderResultPath(payment.order, true, true));
}
