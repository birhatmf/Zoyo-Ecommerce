import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { buildPaymentForm } from "@/lib/nkolay/client";
import { getNkolayConfig, isNkolayConfigured } from "@/lib/nkolay/config";
import { prisma } from "@/lib/prisma";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { resolvePublicBaseUrl } from "@/lib/site-url";

const retrySchema = z.object({
  orderNumber: z.string().trim().min(3).max(64),
  // Sıralı sipariş numarası tek başına yetkilendirme sayılmaz; sipariş
  // oluşturulurken üretilen tahmin edilemez anahtar zorunludur.
  accessToken: z.string().trim().min(16).max(128),
});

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

/**
 * Başarısız kart denemesinden sonra aynı sipariş için yeni bir ödeme denemesi
 * başlatır. Sipariş değişmez; yeni Payment satırı ve yeni clientRefCode üretilir.
 */
export async function POST(request: NextRequest) {
  // Kartla ödeme admin panelinden kapatılmış olabilir.
  const config = await getNkolayConfig();
  if (!config.cardPaymentEnabled) {
    return NextResponse.json(
      { error: "Kart ile ödeme şu anda kullanılamıyor." },
      { status: 409 },
    );
  }

  if (!(await isNkolayConfigured())) {
    return NextResponse.json(
      { error: "Ödeme altyapısı yapılandırılmadı." },
      { status: 503 },
    );
  }

  const ip = getClientIp(request.headers);
  const rate = rateLimit(`payment-retry:${ip}`, 5, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Çok fazla deneme. Lütfen bir süre sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const parsed = retrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz sipariş numarası" }, { status: 400 });
  }

  const order = await prisma.order.findFirst({
    where: {
      orderNumber: parsed.data.orderNumber,
      accessToken: parsed.data.accessToken,
    },
    select: { id: true, orderNumber: true, total: true, status: true },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı" }, { status: 404 });
  }

  // Ödenmiş veya kapanmış siparişe yeni ödeme başlatılamaz.
  if (order.status !== "PENDING" && order.status !== "PAYMENT_PENDING") {
    return NextResponse.json(
      { error: "Bu sipariş için yeni ödeme başlatılamaz." },
      { status: 409 },
    );
  }

  const clientRefCode = buildClientRefCode(order.orderNumber);
  const amount = Number(order.total).toFixed(2);
  const cardHolderIp = ip === "unknown" ? "127.0.0.1" : ip;

  await prisma.payment.create({
    data: {
      orderId: order.id,
      clientRefCode,
      amount,
      currency: "TRY",
      status: "PENDING",
      cardHolderIp,
    },
  });

  try {
    const form = await buildPaymentForm({
      clientRefCode,
      amount,
      cardHolderIp,
      successUrl: paymentCallbackUrl(request),
      failUrl: paymentCallbackUrl(request),
    });

    if (form.fields.rnd) {
      await prisma.payment.update({
        where: { clientRefCode },
        data: { requestRnd: form.fields.rnd },
      });
    }

    return NextResponse.json({ orderNumber: order.orderNumber, ...form });
  } catch (error) {
    console.error("Payment retry: form build failed:", error);
    return NextResponse.json(
      { error: "Ödeme sayfası oluşturulamadı." },
      { status: 503 },
    );
  }
}
