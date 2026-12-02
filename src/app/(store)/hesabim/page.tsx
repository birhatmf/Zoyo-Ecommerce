import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { logoutCustomerAction } from "@/app/(store)/hesabim/actions";
import { CustomerProfileForm } from "@/components/storefront/customer-profile-form";
import { getVerifiedCustomer } from "@/lib/customer-auth";
import { getCustomerOrders } from "@/lib/customer-orders";
import { formatPrice } from "@/lib/format";
import {
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
  formatDate,
} from "@/lib/order-status";

export const metadata: Metadata = {
  title: "Hesabım",
  robots: { index: false },
};

export default async function AccountPage() {
  const customer = await getVerifiedCustomer();
  if (!customer) redirect("/giris?redirect=/hesabim");

  const orders = await getCustomerOrders(customer.id);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-medium sm:text-4xl">Hesabım</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Merhaba {customer.firstName}, siparişlerinizi buradan takip edebilirsiniz.
          </p>
        </div>
        <form action={logoutCustomerAction}>
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-md border border-border px-4 text-sm transition-colors hover:bg-muted"
          >
            Çıkış Yap
          </button>
        </form>
      </div>

      <section className="mt-12">
        <h2 className="font-heading text-xl font-medium">Siparişlerim</h2>
        {orders.length === 0 ? (
          <div className="mt-4 rounded-md border border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Henüz bir siparişiniz yok.
            </p>
            <Link
              href="/urunler"
              className="mt-4 inline-flex h-10 items-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
            >
              Ürünleri Keşfet
            </Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {orders.map((order) => (
              <li key={order.id} className="py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/hesabim/siparis/${order.orderNumber}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(order.createdAt)} · {order.items.length} ürün
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}
                  >
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <ul className="space-y-0.5 text-muted-foreground">
                    {order.items.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        {item.productName}
                        {item.quantity > 1 ? ` × ${item.quantity}` : ""}
                      </li>
                    ))}
                    {order.items.length > 3 && (
                      <li>+{order.items.length - 3} ürün daha</li>
                    )}
                  </ul>
                  <span className="font-heading text-lg">{formatPrice(order.total)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-14 border-t border-border pt-10">
        <h2 className="font-heading text-xl font-medium">Hesap Bilgileri</h2>
        <p className="mt-1 text-sm text-muted-foreground">{customer.email}</p>
        <div className="mt-6 max-w-lg">
          <CustomerProfileForm
            defaultValues={{
              firstName: customer.firstName,
              lastName: customer.lastName,
              phone: customer.phone ?? "",
            }}
          />
        </div>
      </section>
    </div>
  );
}
