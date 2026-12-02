import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getVerifiedCustomer } from "@/lib/customer-auth";
import { getCustomerOrder } from "@/lib/customer-orders";
import { formatPrice } from "@/lib/format";
import {
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
  formatDate,
} from "@/lib/order-status";
import { PRODUCTION_STAGE_LABELS } from "@/lib/order-production";

export const metadata: Metadata = {
  title: "Sipariş Detayı",
  robots: { index: false },
};

type OrderDetailProps = {
  params: Promise<{ orderNumber: string }>;
};

export default async function AccountOrderDetailPage({ params }: OrderDetailProps) {
  const { orderNumber } = await params;
  const customer = await getVerifiedCustomer();
  if (!customer) {
    redirect(`/giris?redirect=${encodeURIComponent(`/hesabim/siparis/${orderNumber}`)}`);
  }

  // Sorgu hem müşteri kimliği hem sipariş numarasıyla sınırlıdır: başka bir
  // üyenin sipariş numarası bilinse bile erişilemez (notFound).
  const order = await getCustomerOrder(customer.id, orderNumber);
  if (!order) notFound();

  const paidPayment = order.payments[0];
  const address = [
    order.address,
    `${order.district} / ${order.city}`,
    order.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <Link
        href="/hesabim"
        className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
      >
        ← Hesabım
      </Link>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-medium sm:text-3xl">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{formatDate(order.createdAt)}</p>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}
        >
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </div>

      {(order.productionStage || paidPayment) && (
        <div className="mt-8 space-y-2 rounded-md border border-border bg-secondary/40 p-4 text-sm">
          {order.productionStage && (
            <p>
              <span className="text-muted-foreground">Üretim durumu: </span>
              {PRODUCTION_STAGE_LABELS[order.productionStage]}
            </p>
          )}
          {paidPayment && (
            <p>
              <span className="text-muted-foreground">Ödeme: </span>
              Alındı
              {paidPayment.installment && paidPayment.installment > 1
                ? ` · ${paidPayment.installment} taksit`
                : ""}
            </p>
          )}
          {order.productionNote && (
            <p>
              <span className="text-muted-foreground">Kargo/teslimat: </span>
              {order.productionNote}
            </p>
          )}
        </div>
      )}

      <section className="mt-10">
        <h2 className="font-heading text-lg font-medium">Ürünler</h2>
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div>
                <p>{item.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {item.productCode} · {item.quantity} adet
                </p>
              </div>
              <span className="shrink-0 font-medium">{formatPrice(item.totalPrice)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Ara toplam</dt>
            <dd>{formatPrice(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-medium">
            <dt>Toplam</dt>
            <dd className="font-heading text-xl">{formatPrice(order.total)}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-10 grid gap-8 border-t border-border pt-8 sm:grid-cols-2">
        <div>
          <h2 className="font-heading text-lg font-medium">Teslimat</h2>
          <p className="mt-2 text-sm">
            {order.customerFirstName} {order.customerLastName}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{order.phone}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{address}</p>
        </div>
        <div>
          <h2 className="font-heading text-lg font-medium">Fatura</h2>
          {order.invoiceType === "CORPORATE" ? (
            <>
              <p className="mt-2 text-sm">{order.companyName}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                VD: {order.taxOffice} · VKN: {order.taxNumber}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Bireysel fatura</p>
          )}
          {order.invoiceAddress && (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {order.invoiceAddress}
            </p>
          )}
        </div>
      </section>

      {order.customerNote && (
        <section className="mt-8 border-t border-border pt-8">
          <h2 className="font-heading text-lg font-medium">Sipariş Notunuz</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {order.customerNote}
          </p>
        </section>
      )}
    </div>
  );
}
