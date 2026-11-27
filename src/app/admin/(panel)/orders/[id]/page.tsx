import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";

import {
  deleteOrderAction,
  updateOrderContactAction,
} from "@/app/admin/(panel)/orders/actions";
import { requireAdmin } from "@/lib/auth";
import { getOrderNoteTemplates } from "@/lib/order";
import {
  formatDate,
  ORDER_STATUS_BADGE_CLASSES,
  ORDER_STATUS_LABELS,
} from "@/lib/order-status";
import { PRODUCTION_STAGE_LABELS } from "@/lib/order-production";
import { formatPrice, whatsappUrl } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ConfirmDeleteButton } from "@/components/admin/confirm-delete-button";
import { OrderEmailResend } from "@/components/admin/order-email-resend";
import { OrderManagePanel } from "@/components/admin/order-manage-panel";
import { OrderNotes } from "@/components/admin/order-notes";
import { PrintButton } from "@/components/admin/print-button";
import { CopyIbanButton } from "@/components/storefront/copy-iban-button";

type OrderDetailPageProps = {
  params: Promise<{ id: string }>;
};

export const metadata: Metadata = {
  title: "Sipariş Detayı",
};

const INVOICE_TYPE_LABELS = {
  INDIVIDUAL: "Bireysel",
  CORPORATE: "Kurumsal",
} as const;

export default async function AdminOrderDetailPage({ params }: OrderDetailPageProps) {
  const { id } = await params;

  const admin = await requireAdmin();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          product: {
            include: {
              images: {
                orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
                take: 1,
              },
            },
          },
        },
      },
      notes: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
    },
  });
  if (!order) notFound();

  // Sipariş geçmişi, not şablonları ve havale hesapları
  const [orderHistory, noteTemplates, bankAccounts] = await Promise.all([
    prisma.auditLog.findMany({
      where: { entityType: "Order", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    getOrderNoteTemplates(),
    prisma.bankAccount.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  const waLink = whatsappUrl(
    order.phoneNormalized,
    `Merhaba,\n\n${order.orderNumber} numaralı siparişiniz hakkında iletişime geçmek istiyoruz.`,
  );

  const subtotal = order.items.reduce(
    (sum, item) => sum + Number(item.totalPrice),
    0,
  );

  // Tutarlılık kontrolü: items toplamı ile kayıtlı tutar uyuşmuyorsa uyar (madde 6)
  const subtotalRounded = Number(subtotal.toFixed(2));
  const totalRounded = Number(order.total);
  const totalMismatch = Math.abs(subtotalRounded - totalRounded) > 0.01;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/orders"
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline print:hidden"
          >
            ← Siparişler
          </Link>
          <h1 className="mt-1 font-heading text-xl font-medium">
            Sipariş {order.orderNumber}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(order.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`inline-block rounded-full border px-3 py-1 text-xs ${ORDER_STATUS_BADGE_CLASSES[order.status]}`}>
            {ORDER_STATUS_LABELS[order.status]}
          </span>
          <PrintButton />
          {admin.role === "ADMIN" && (
            <span className="print:hidden">
              <ConfirmDeleteButton
                action={deleteOrderAction}
                hiddenFields={{ id: order.id }}
                label="Siparişi Sil"
                entityName={`${order.orderNumber} numaralı sipariş`}
              />
            </span>
          )}
        </div>
      </div>

      {/* Tutarlılık uyarısı */}
      {totalMismatch && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-amber-300/40 bg-amber-50 p-3 text-sm text-amber-900"
        >
          ⚠ Tutar tutarsızlığı: Sipariş ürünleri toplamı (
          {formatPrice(subtotalRounded)}) ile kayıtlı genel toplam (
          {formatPrice(totalRounded)}) eşleşmiyor. Fiyatlar sipariş sonrası
          değişmiş olabilir — müşteriyle teyit edin.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {/* A. Müşteri & Fatura Bilgileri */}
          <section className="rounded-md border border-border bg-card p-5">
            <h2 className="text-sm font-medium">Müşteri &amp; Fatura Bilgileri</h2>
            <div className="mt-4 grid gap-6 sm:grid-cols-3">
              <div>
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Müşteri
                </h3>
                <dl className="mt-2.5 space-y-2 text-sm">
                  <div>
                    <dt className="sr-only">Ad Soyad</dt>
                    <dd className="font-medium">
                      {order.customerFirstName} {order.customerLastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Telefon</dt>
                    <dd>
                      <a href={`tel:${order.phoneNormalized}`} className="underline-offset-4 hover:underline">
                        {order.phoneNormalized}
                      </a>
                      {" — "}
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent underline-offset-4 hover:underline print:hidden"
                      >
                        <MessageCircle className="size-3.5" />
                        WhatsApp
                      </a>
                    </dd>
                  </div>
                  {order.email && (
                    <div>
                      <dt className="text-xs text-muted-foreground">E-posta</dt>
                      <dd className="break-all">{order.email}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <div>
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Teslimat Adresi
                </h3>
                <address className="mt-2.5 text-sm leading-relaxed not-italic">
                  {order.address}
                  <br />
                  {order.district} / {order.city}
                  {order.postalCode && (
                    <>
                      <br />
                      {order.postalCode}
                    </>
                  )}
                </address>
              </div>

              <div>
                <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Fatura ({INVOICE_TYPE_LABELS[order.invoiceType]})
                </h3>
                <dl className="mt-2.5 space-y-2 text-sm">
                  {order.invoiceType === "INDIVIDUAL" ? (
                    <div>
                      <dt className="text-xs text-muted-foreground">T.C. Kimlik No</dt>
                      <dd>{order.tcNumber ?? "—"}</dd>
                    </div>
                  ) : (
                    <>
                      <div>
                        <dt className="text-xs text-muted-foreground">Şirket Ünvanı</dt>
                        <dd className="font-medium">{order.companyName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Vergi Dairesi / No</dt>
                        <dd>
                          {order.taxOffice} / {order.taxNumber}
                        </dd>
                      </div>
                    </>
                  )}
                  {order.invoiceAddress && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Fatura Adresi</dt>
                      <dd className="leading-relaxed">{order.invoiceAddress}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </div>

            {(order.customerNote || order.adminNote) && (
              <div className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                {order.customerNote && (
                  <p>
                    <span className="text-muted-foreground">Müşteri notu: </span>
                    {order.customerNote}
                  </p>
                )}
                {order.adminNote && (
                  <p>
                    <span className="text-muted-foreground">Yönetici notu: </span>
                    {order.adminNote}
                  </p>
                )}
              </div>
            )}

            {/* İletişim bilgilerini düzenle */}
            <details className="mt-5 border-t border-border pt-4 print:hidden">
              <summary className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-foreground">
                İletişim Bilgilerini Düzenle
              </summary>
              <form action={updateOrderContactAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="orderId" value={order.id} />
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">Ad *</span>
                  <input
                    name="customerFirstName"
                    required
                    defaultValue={order.customerFirstName}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">Soyad *</span>
                  <input
                    name="customerLastName"
                    required
                    defaultValue={order.customerLastName}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">Telefon *</span>
                  <input
                    name="phone"
                    required
                    type="tel"
                    inputMode="tel"
                    placeholder="05xx xxx xx xx"
                    defaultValue={order.phoneNormalized}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">E-posta</span>
                  <input
                    name="email"
                    type="email"
                    defaultValue={order.email ?? ""}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">İl *</span>
                  <input
                    name="city"
                    required
                    defaultValue={order.city}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">İlçe *</span>
                  <input
                    name="district"
                    required
                    defaultValue={order.district}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs text-muted-foreground">Adres *</span>
                  <textarea
                    name="address"
                    required
                    rows={2}
                    defaultValue={order.address}
                    className="w-full resize-y rounded-md border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-ring"
                  />
                </label>
                <label className="block sm:max-w-[160px]">
                  <span className="mb-1 block text-xs text-muted-foreground">Posta Kodu</span>
                  <input
                    name="postalCode"
                    inputMode="numeric"
                    maxLength={5}
                    defaultValue={order.postalCode ?? ""}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm outline-none focus:border-ring"
                  />
                </label>
                <div className="flex items-end justify-end sm:col-span-2">
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
                  >
                    Bilgileri Güncelle
                  </button>
                </div>
              </form>
            </details>
          </section>

          {/* B. Ürün Listesi (tablo görünümü) */}
          <section className="overflow-hidden rounded-md border border-border bg-card">
            <h2 className="border-b border-border px-5 py-3 text-sm font-medium">
              Sipariş Ürünleri
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 text-left text-xs text-muted-foreground uppercase">
                    <th className="px-5 py-2.5 text-center font-medium w-[64px]">Görsel</th>
                    <th className="px-3 py-2.5 font-medium">Ürün</th>
                    <th className="px-3 py-2.5 font-medium">Kod</th>
                    <th className="px-3 py-2.5 text-right font-medium">Birim Fiyat</th>
                    <th className="px-3 py-2.5 text-right font-medium">Adet</th>
                    <th className="px-5 py-2.5 text-right font-medium">Toplam</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => {
                    const image = item.product?.images[0];
                    return (
                      <tr key={item.id} className="border-b border-border last:border-b-0 hover:bg-secondary/30">
                        <td className="px-5 py-2.5">
                          <div className="relative mx-auto size-12 overflow-hidden rounded border border-border bg-muted">
                            {image ? (
                              <Image
                                src={image.url}
                                alt={image.altText ?? item.productName}
                                fill
                                sizes="48px"
                                className="object-cover"
                              />
                            ) : (
                              <span className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground/50">
                                {item.productName.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="max-w-[320px] px-3 py-2.5">
                          <span className="block font-medium">{item.productName}</span>
                          {item.product?.shortDescription && (
                            <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted-foreground print:line-clamp-none">
                              {item.product.shortDescription}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                          {item.productCode}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          {formatPrice(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{item.quantity}</td>
                        <td className="px-5 py-2.5 text-right font-medium whitespace-nowrap tabular-nums">
                          {formatPrice(item.totalPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-b border-border bg-secondary/50">
                    <td colSpan={5} className="px-5 py-2 text-right text-sm">
                      Ara Toplam
                    </td>
                    <td className="px-5 py-2 text-right whitespace-nowrap tabular-nums">
                      {formatPrice(subtotal)}
                    </td>
                  </tr>
                  <tr className="bg-secondary/50">
                    <td colSpan={5} className="px-5 py-3 text-right text-sm font-medium">
                      Genel Toplam
                    </td>
                    <td className="px-5 py-3 text-right font-heading text-lg font-medium whitespace-nowrap">
                      {formatPrice(order.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Havale / EFT bilgileri (yazdırmada da görünür) */}
          {bankAccounts.length > 0 && (
            <section className="rounded-md border border-border bg-card p-5">
              <h2 className="text-sm font-medium">Havale / EFT Bilgileri</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Müşteriye iletebileceğiniz hesap bilgileri.
              </p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {bankAccounts.map((account) => (
                  <li key={account.id} className="rounded-md border border-border p-3">
                    <p className="text-sm font-medium">{account.bankName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {account.accountHolder}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <code className="text-xs tracking-wide break-all">
                        {account.iban}
                      </code>
                      <span className="print:hidden">
                        <CopyIbanButton iban={account.iban} />
                      </span>
                    </div>
                    {account.description && (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {account.description}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* C. Yönetici Maddeleri & Notlar */}
          <OrderNotes orderId={order.id} notes={order.notes} templates={noteTemplates} />

          {/* Yasal onaylar (KVKK ispat kaydı) */}
          <LegalConsentCard order={order} />

          {/* D. Sipariş Geçmişi (audit) */}
          <section className="rounded-md border border-border bg-card p-5">
            <h2 className="text-sm font-medium">Sipariş Geçmişi</h2>
            {orderHistory.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Henüz kayıt yok.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {orderHistory.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="leading-snug">{entry.summary}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {entry.actorEmail ?? "Sistem"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatDate(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="print:hidden">
          {/* Durum + iptal + not (ayrı formlar) */}
          <OrderManagePanel
            orderId={order.id}
            currentStatus={order.status}
            adminNote={order.adminNote}
          />

          {/* Tekrar / manuel e-posta gönderimi */}
          <div className="mt-4">
            <OrderEmailResend orderId={order.id} hasEmail={Boolean(order.email)} />
          </div>

          {/* Üretim durumu özeti */}
          <div className="mt-4 rounded-md border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Üretim Takibi</h2>
              <Link
                href="/admin/orders/production"
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Panoya git →
              </Link>
            </div>
            <p className="mt-3 text-sm">
              {order.productionStage
                ? PRODUCTION_STAGE_LABELS[order.productionStage]
                : "Üretime alınmadı"}
            </p>
            {order.productionStage === "UPHOLSTERY" && (
              <p className={`mt-1 text-xs ${order.upholsteryDone ? "text-emerald-600" : "text-muted-foreground"}`}>
                {order.upholsteryDone
                  ? "✓ Minder / döşeme tamamlandı"
                  : "Minder / döşeme bekliyor"}
              </p>
            )}
            {order.productionNote && (
              <p className="mt-2 text-xs text-muted-foreground">📝 {order.productionNote}</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

const CONSENT_LABELS: Record<string, string> = {
  preliminaryInfo: "Ön Bilgilendirme Formu",
  distanceSales: "Mesafeli Satış Sözleşmesi",
  kvkk: "KVKK Aydınlatma Metni",
  privacy: "Gizlilik Politikası",
};

type LegalSnapshotEntry = { slug?: string; title?: string; version?: string };

function LegalConsentCard({
  order,
}: {
  order: {
    acceptedTerms: unknown;
    acceptedLegal: unknown;
    consentIp: string | null;
    consentUserAgent: string | null;
  };
}) {
  const terms =
    order.acceptedTerms && typeof order.acceptedTerms === "object"
      ? (order.acceptedTerms as Record<string, unknown>)
      : null;
  const acceptedAt =
    typeof terms?.acceptedAt === "string" ? terms.acceptedAt : null;

  const acceptedKeys = terms
    ? Object.keys(CONSENT_LABELS).filter((key) => terms[key] === true)
    : [];

  const snapshot = Array.isArray(order.acceptedLegal)
    ? (order.acceptedLegal as LegalSnapshotEntry[])
    : [];

  return (
    <section className="rounded-md border border-border bg-card p-5">
      <h2 className="text-sm font-medium">Yasal Onaylar</h2>
      {!terms ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Bu sipariş için yasal onay kaydı yok.
        </p>
      ) : (
        <>
          <ul className="mt-3 space-y-1.5 text-sm">
            {acceptedKeys.length > 0 ? (
              acceptedKeys.map((key) => (
                <li key={key} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-0.5 text-emerald-600">✓</span>
                  <span>{CONSENT_LABELS[key]}</span>
                </li>
              ))
            ) : (
              <li className="text-muted-foreground">Onay kalemi kaydı yok.</li>
            )}
          </ul>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Onay zamanı</dt>
              <dd>{acceptedAt ? formatDate(new Date(acceptedAt)) : "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">IP adresi</dt>
              <dd>{order.consentIp ?? "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">Tarayıcı (User-Agent)</dt>
              <dd className="break-all">{order.consentUserAgent ?? "—"}</dd>
            </div>
          </dl>
          {snapshot.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                Kabul edilen metin sürümleri
              </p>
              <ul className="mt-2 space-y-1 text-xs">
                {snapshot.map((entry, index) => (
                  <li key={`${entry.slug ?? index}`}>
                    <span className="font-medium">{entry.title ?? entry.slug}</span>
                    {entry.version && (
                      <span className="text-muted-foreground">
                        {" "}— {new Date(entry.version).toLocaleDateString("tr-TR")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
