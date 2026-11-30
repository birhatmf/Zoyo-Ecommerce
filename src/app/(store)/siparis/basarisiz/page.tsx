import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PaymentRetryButton } from "@/components/storefront/payment-retry-button";
import { formatPrice } from "@/lib/format";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Ödeme Tamamlanamadı",
  robots: { index: false },
};

type FailPageProps = {
  searchParams: Promise<{ order?: string; token?: string; reason?: string }>;
};

export default async function PaymentFailPage({ searchParams }: FailPageProps) {
  const { order: orderNumber, token } = await searchParams;

  // Sipariş bilgisi yoksa (geçersiz callback) yalnızca genel mesaj gösterilir.
  // Sipariş kaydı yalnızca sipariş numarası + accessToken eşleşirse okunur.
  const order =
    orderNumber && token
      ? await prisma.order.findFirst({
          where: { orderNumber, accessToken: token },
          select: {
            orderNumber: true,
            total: true,
            status: true,
            payments: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { status: true, failReason: true },
            },
          },
        })
      : null;

  if (orderNumber && !order) notFound();

  const lastPayment = order?.payments[0];
  const canRetry =
    order !== null && (order.status === "PENDING" || order.status === "PAYMENT_PENDING");

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 md:py-20">
      <div className="text-center">
        <p className="text-xs font-medium tracking-[0.2em] text-destructive uppercase">
          Ödeme Tamamlanamadı
        </p>
        <h1 className="mt-4 font-heading text-3xl font-medium sm:text-4xl">
          Ödemeniz alınamadı
        </h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          Banka işlemi onaylamadı. Kart bilgilerinizi kontrol edip tekrar
          deneyebilirsiniz. Siparişiniz iptal edilmedi; ödeme tamamlanana kadar
          beklemede kalır.
        </p>

        {lastPayment?.failReason && (
          <p className="mt-4 rounded-md border border-border bg-secondary/50 px-4 py-2 text-xs text-muted-foreground">
            Banka yanıtı: {lastPayment.failReason}
          </p>
        )}

        {order && (
          <div className="mx-auto mt-8 inline-flex flex-col items-center gap-1 rounded-md border border-border bg-secondary/60 px-8 py-5">
            <span className="text-xs text-muted-foreground">Sipariş Numaranız</span>
            <span className="font-heading text-2xl font-medium tracking-wide">
              {order.orderNumber}
            </span>
            <span className="mt-1 text-sm text-muted-foreground">
              Toplam: <strong className="text-foreground">{formatPrice(order.total)}</strong>
            </span>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {canRetry && order && (
            <PaymentRetryButton
              orderNumber={order.orderNumber}
              accessToken={token ?? ""}
            />
          )}
          <Link
            href={order ? `/sepet` : "/urunler"}
            className="inline-flex h-11 items-center justify-center rounded-md border border-border px-8 text-sm font-medium transition-colors hover:bg-muted"
          >
            {order ? "Sepete Dön" : "Ürünleri Keşfet"}
          </Link>
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          Sorun devam ederse bizimle iletişime geçebilirsiniz.
        </p>
        <p className="mt-4">
          <Link
            href="/iletisim"
            className="text-sm text-accent underline underline-offset-4"
          >
            İletişim sayfası
          </Link>
        </p>
      </div>
    </div>
  );
}
