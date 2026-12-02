import { NextResponse, type NextRequest } from "next/server";

import { getVerifiedCustomer } from "@/lib/customer-auth";
import { buildPaymentForm } from "@/lib/nkolay/client";
import { getNkolayConfig, isNkolayConfigured } from "@/lib/nkolay/config";
import { createOrderFromCart } from "@/lib/orders/create";
import { prisma } from "@/lib/prisma";
import { getClientIp, rateLimit, UNKNOWN_IP_LIMITS } from "@/lib/rate-limit";
import { resolvePublicBaseUrl } from "@/lib/site-url";
import { checkoutSchemaWithInvoice } from "@/validations/order";

// Türkçe karakter içermeyen, benzersiz ödeme referansı.
function buildClientRefCode(orderNumber: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
  return `${orderNumber}-${suffix}`;
}

function paymentCallbackUrl(request: NextRequest): string {
  // Banka bu adrese POST yapar; herkese açık olmalıdır. Localhost asla
  // kullanılmaz (banka reddeder ve kullanıcı iç adrese düşer).
  const base =
    process.env.NKOLAY_CALLBACK_BASE_URL?.trim() || resolvePublicBaseUrl(request);
  return `${base.replace(/\/+$/, "")}/api/payment/nkolay/callback`;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  // Tutar istemciden alınmaz; zod şemasında amount alanı yoktur.
  const parsed = checkoutSchemaWithInvoice.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json(
      { error: "Lütfen form alanlarını kontrol edin.", fieldErrors },
      { status: 400 },
    );
  }

  // Kartla ödeme admin panelinden kapatılmış olabilir.
  const config = await getNkolayConfig();
  if (!config.cardPaymentEnabled) {
    return NextResponse.json(
      { error: "Kart ile ödeme şu anda kullanılamıyor. Lütfen havale/EFT seçeneğini kullanın." },
      { status: 409 },
    );
  }

  if (!(await isNkolayConfigured())) {
    console.error("Nkolay payment init: NKOLAY_* ortam değişkenleri eksik.");
    return NextResponse.json(
      { error: "Ödeme altyapısı yapılandırılmadı. Lütfen bizimle iletişime geçin." },
      { status: 503 },
    );
  }

  const limit = ip === "unknown" ? UNKNOWN_IP_LIMITS.orderPer10Min : 5;
  const rate = rateLimit(`payment-init:${ip}`, limit, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Çok fazla ödeme denemesi. Lütfen bir süre sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  const consentUserAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
  const cardHolderIp = ip === "unknown" ? "127.0.0.1" : ip;

  // Üye girişi varsa sipariş hesaba bağlanır; yoksa misafir sipariş oluşur.
  const customer = await getVerifiedCustomer();

  let created: Awaited<ReturnType<typeof createOrderFromCart>>;
  try {
    created = await createOrderFromCart(parsed.data, {
      ip: ip === "unknown" ? null : ip,
      userAgent: consentUserAgent,
      customerId: customer?.id ?? null,
    });
  } catch (error) {
    console.error("Payment init: order creation failed:", error);
    return NextResponse.json(
      { error: "Sipariş oluşturulamadı. Lütfen tekrar deneyin." },
      { status: 500 },
    );
  }

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: created.status });
  }

  const clientRefCode = buildClientRefCode(created.order.orderNumber);
  const amount = Number(created.order.total).toFixed(2);

  try {
    await prisma.payment.create({
      data: {
        orderId: created.order.id,
        clientRefCode,
        amount,
        currency: "TRY",
        status: "PENDING",
        cardHolderIp,
      },
    });
  } catch (error) {
    console.error("Payment init: payment record failed:", error);
    return NextResponse.json(
      { error: "Ödeme kaydı oluşturulamadı. Lütfen tekrar deneyin." },
      { status: 500 },
    );
  }

  const callbackUrl = paymentCallbackUrl(request);

  try {
    const form = await buildPaymentForm({
      clientRefCode,
      amount,
      cardHolderIp,
      successUrl: callbackUrl,
      failUrl: callbackUrl,
    });

    // requestRnd iz kaydı için saklanır (callback'teki RND farklıdır).
    const rnd = form.fields.rnd;
    if (rnd) {
      await prisma.payment.update({
        where: { clientRefCode },
        data: { requestRnd: rnd },
      });
    }

    return NextResponse.json({
      orderNumber: created.order.orderNumber,
      ...form,
    });
  } catch (error) {
    console.error("Payment init: form build failed:", error);
    return NextResponse.json(
      { error: "Ödeme sayfası oluşturulamadı. Lütfen tekrar deneyin." },
      { status: 503 },
    );
  }
}
