import { NextResponse, after, type NextRequest } from "next/server";

import { getVerifiedCustomer } from "@/lib/customer-auth";
import { notifyOrderCreated } from "@/lib/email/order-notifications";
import { notifyNewOrderTelegram } from "@/lib/notify/order-notifications";
import { createOrderFromCart } from "@/lib/orders/create";
import { getClientIp, rateLimit, UNKNOWN_IP_LIMITS } from "@/lib/rate-limit";
import { checkoutSchemaWithInvoice } from "@/validations/order";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    // Geçersiz JSON: kötü niyetli değil, sadece 400. Limiti tetikleme.
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const parsed = checkoutSchemaWithInvoice.safeParse(body);
  if (!parsed.success) {
    // Form alanları geçersiz: kötü niyetli değil, sadece 400. Limiti tetikleme.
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

  // Validasyondan geçen istekler için spam limiti uygula (IP başına 10 dk'da 5).
  // Bu sayede form hataları kullanıcıyı haksız yere bloklamaz; ama tekrarlanan
  // geçerli istekler (örn. otomasyon saldırıları) sınırlanır.
  const orderLimit = ip === "unknown" ? UNKNOWN_IP_LIMITS.orderPer10Min : 5;
  const limit = rateLimit(`order-create:${ip}`, orderLimit, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Çok fazla sipariş talebi gönderildi. Lütfen bir süre sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  // KVKK ispat yükü: onayın alındığı IP ve tarayıcı kaydedilir.
  const consentUserAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  // Üye girişi varsa sipariş hesaba bağlanır; yoksa misafir sipariş oluşur.
  // Kimlik istemciden değil, imzalı oturum çerezinden okunur.
  const customer = await getVerifiedCustomer();

  let result: Awaited<ReturnType<typeof createOrderFromCart>>;
  try {
    result = await createOrderFromCart(parsed.data, {
      ip: ip === "unknown" ? null : ip,
      userAgent: consentUserAgent,
      customerId: customer?.id ?? null,
    });
  } catch (error) {
    console.error("Order creation failed:", error);
    return NextResponse.json(
      { error: "Sipariş oluşturulamadı. Lütfen tekrar deneyin." },
      { status: 500 },
    );
  }

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const orderId = result.order.id;

  // Yanıttan sonra gönder: bildirim hatası siparişi etkilemez.
  after(() => notifyOrderCreated(orderId));
  after(() => notifyNewOrderTelegram(orderId));

  return NextResponse.json(
    {
      orderNumber: result.order.orderNumber,
      accessToken: result.order.accessToken,
    },
    { status: 201 },
  );
}
