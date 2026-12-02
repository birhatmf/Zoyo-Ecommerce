"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CreditCard, Landmark } from "lucide-react";
import { clearCart } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import type { StorefrontTextKey } from "@/lib/storefront-text";
import { effectivePrice, useCartProducts } from "@/lib/use-cart-products";
import { LegalModal } from "@/components/storefront/legal-modal";

type PaymentMethod = "CARD" | "TRANSFER";

type FormState = {
  customerFirstName: string;
  customerLastName: string;
  phone: string;
  email: string;
  city: string;
  district: string;
  postalCode: string;
  address: string;
  invoiceType: "INDIVIDUAL" | "CORPORATE";
  tcNumber: string;
  companyName: string;
  taxOffice: string;
  taxNumber: string;
  invoiceAddress: string;
  note: string;
  paymentMethod: PaymentMethod;
  acceptPreliminaryInfo: boolean;
  acceptDistanceSales: boolean;
  acceptKvkk: boolean;
  acceptPrivacy: boolean;
  acceptMarketing: boolean;
};

const initialState: FormState = {
  customerFirstName: "",
  customerLastName: "",
  phone: "",
  email: "",
  city: "",
  district: "",
  postalCode: "",
  address: "",
  invoiceType: "INDIVIDUAL",
  tcNumber: "",
  companyName: "",
  taxOffice: "",
  taxNumber: "",
  invoiceAddress: "",
  note: "",
  paymentMethod: "CARD",
  acceptPreliminaryInfo: false,
  acceptDistanceSales: false,
  acceptKvkk: false,
  acceptPrivacy: false,
  acceptMarketing: false,
};

type LegalLink = {
  name: "acceptPreliminaryInfo" | "acceptDistanceSales" | "acceptKvkk" | "acceptPrivacy";
  label: string;
  href: string;
  slug: string;
};

const legalLinks: LegalLink[] = [
  {
    name: "acceptPreliminaryInfo",
    label: "Ön bilgilendirme formu",
    href: "/on-bilgilendirme",
    slug: "on-bilgilendirme",
  },
  {
    name: "acceptDistanceSales",
    label: "Mesafeli satış sözleşmesi",
    href: "/mesafeli-satis-sozlesmesi",
    slug: "mesafeli-satis-sozlesmesi",
  },
  { name: "acceptKvkk", label: "KVKK aydınlatma metni", href: "/kvkk", slug: "kvkk" },
  {
    name: "acceptPrivacy",
    label: "Gizlilik politikası",
    href: "/gizlilik-politikasi",
    slug: "gizlilik-politikasi",
  },
];

type PaymentFormResponse = {
  orderNumber: string;
  accessToken?: string;
  paymentUrl: string;
  fields: Record<string, string>;
};

/** Banka ödeme sayfasına gizli form ile POST eder. */
function submitPaymentForm({ paymentUrl, fields }: PaymentFormResponse) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = paymentUrl;
  form.style.display = "none";

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

export function CheckoutForm({
  orderNotes = [],
  texts,
  cardPaymentEnabled = true,
  customer = null,
}: {
  orderNotes?: string[];
  texts?: Record<StorefrontTextKey, string>;
  cardPaymentEnabled?: boolean;
  // Giriş yapmış üyenin bilgileri; misafir checkout'ta null.
  customer?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  } | null;
}) {
  const { cart, products, isLoading } = useCartProducts();
  const [form, setForm] = useState<FormState>(() => ({
    ...initialState,
    // Üye girişi varsa iletişim alanları hazır dolar; müşteri değiştirebilir.
    customerFirstName: customer?.firstName ?? "",
    customerLastName: customer?.lastName ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    // Kart ödemesi kapalıysa varsayılan havale/EFT olur.
    paymentMethod: cardPaymentEnabled ? "CARD" : "TRANSFER",
  }));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  const productMap = new Map(products.map((product) => [product.id, product]));
  const activeItems = isLoading ? [] : cart.filter((item) => productMap.has(item.productId));
  const total = activeItems.reduce((sum, item) => {
    const product = productMap.get(item.productId);
    return product ? sum + effectivePrice(product) * item.quantity : sum;
  }, 0);

  if (!isLoading && cart.length > 0 && activeItems.length === 0) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-heading text-2xl font-medium">
          Sepetinizdeki ürünler artık mevcut değil
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Lütfen sepetinizi güncelleyip tekrar deneyin.
        </p>
        <Link
          href="/sepet"
          className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-8 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          Sepete Dön
        </Link>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-heading text-2xl font-medium">Sepetiniz boş</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Sipariş oluşturmak için önce sepetinize ürün ekleyin.
        </p>
        <Link
          href="/urunler"
          className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-8 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
        >
          Ürünleri Keşfet
        </Link>
      </div>
    );
  }

  function update<K extends keyof FormState>(name: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [name]: value }));
    setFieldErrors((previous) => {
      if (!previous[name]) return previous;
      const next = { ...previous };
      delete next[name];
      return next;
    });
  }

  // Sözleşme modal'inde gösterilen canlı sipariş özeti.
  const summary = (
    <>
      <p className="font-medium text-foreground">
        {form.customerFirstName || "—"} {form.customerLastName}
      </p>
      <p className="mt-1 text-muted-foreground">
        {form.address || "—"}, {form.district} {form.city}
      </p>
      <p className="text-muted-foreground">
        {form.phone || "—"}
        {form.email ? ` · ${form.email}` : ""}
      </p>
      <ul className="mt-3 space-y-1">
        {activeItems.map((item) => {
          const product = productMap.get(item.productId);
          if (!product) return null;
          return (
            <li key={item.productId} className="flex justify-between gap-3">
              <span>
                {product.name} <span className="text-muted-foreground">× {item.quantity}</span>
              </span>
              <span className="shrink-0">{formatPrice(effectivePrice(product) * item.quantity)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex justify-between border-t border-border pt-2 font-medium text-foreground">
        <span>Toplam</span>
        <span>{formatPrice(total)}</span>
      </p>
    </>
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setIsPending(true);
    try {
      // Fatura adresi boşsa teslimat adresi kullanılır (form'daki vaat).
      const invoiceAddress = form.invoiceAddress.trim() || form.address.trim();
      const payload = { ...form, invoiceAddress };
      const endpoint =
        form.paymentMethod === "CARD" ? "/api/payment/nkolay/init" : "/api/orders";

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          items: activeItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setFieldErrors(data.fieldErrors ?? {});
        setFormError(data.error ?? "Sipariş oluşturulamadı. Lütfen tekrar deneyin.");
        return;
      }

      if (form.paymentMethod === "CARD") {
        // Sepet temizlenmez: ödeme yarıda kalırsa müşteri sepetini kaybetmesin.
        submitPaymentForm(data as PaymentFormResponse);
        return;
      }

      clearCart();
      router.push(
        `/siparis/basarili?order=${encodeURIComponent(data.orderNumber)}&token=${encodeURIComponent(data.accessToken ?? "")}`,
      );
    } catch {
      setFormError("Sipariş oluşturulamadı. Lütfen tekrar deneyin.");
    } finally {
      setIsPending(false);
    }
  }

  const inputClass = (name: keyof FormState) =>
    fieldErrors[name] ? "border-destructive" : undefined;

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-secondary/40 px-4 py-3 text-sm">
        {customer ? (
          <>
            <span className="text-muted-foreground">
              <strong className="font-medium text-foreground">
                {customer.firstName} {customer.lastName}
              </strong>{" "}
              olarak giriş yaptınız. Sipariş bu hesaba kaydedilecek.
            </span>
            <Link
              href="/hesabim"
              className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Hesabım
            </Link>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">
              <strong className="font-medium text-foreground">Üye olmadan</strong>{" "}
              devam ediyorsunuz. Siparişlerinizi tek yerden takip etmek isterseniz{" "}
              <Link href="/giris?redirect=/siparis" className="text-foreground underline underline-offset-4">
                giriş yapın
              </Link>{" "}
              veya{" "}
              <Link href="/kayit" className="text-foreground underline underline-offset-4">
                üye olun
              </Link>
              .
            </span>
          </>
        )}
      </div>

      <form onSubmit={handleSubmit} className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-10">
        <fieldset>
          <legend className="font-heading text-lg font-medium">{texts?.["checkout.contactHeading"] ?? "İletişim Bilgileri"}</legend>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Ad *" error={fieldErrors.customerFirstName}>
              <input
                required
                autoComplete="given-name"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("customerFirstName") ?? ""}`}
                value={form.customerFirstName}
                onChange={(event) => update("customerFirstName", event.target.value)}
              />
            </Field>
            <Field label="Soyad *" error={fieldErrors.customerLastName}>
              <input
                required
                autoComplete="family-name"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("customerLastName") ?? ""}`}
                value={form.customerLastName}
                onChange={(event) => update("customerLastName", event.target.value)}
              />
            </Field>
            <Field label="Telefon *" error={fieldErrors.phone}>
              <input
                required
                type="tel"
                inputMode="tel"
                placeholder="05xx xxx xx xx"
                autoComplete="tel"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("phone") ?? ""}`}
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
              />
            </Field>
            <Field label="E-posta" error={fieldErrors.email}>
              <input
                type="email"
                autoComplete="email"
                required
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("email") ?? ""}`}
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-heading text-lg font-medium">{texts?.["checkout.deliveryHeading"] ?? "Teslimat Adresi"}</legend>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="İl *" error={fieldErrors.city}>
              <input
                required
                autoComplete="address-level1"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("city") ?? ""}`}
                value={form.city}
                onChange={(event) => update("city", event.target.value)}
              />
            </Field>
            <Field label="İlçe *" error={fieldErrors.district}>
              <input
                required
                autoComplete="address-level2"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("district") ?? ""}`}
                value={form.district}
                onChange={(event) => update("district", event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Adres *" error={fieldErrors.address}>
              <textarea
                required
                rows={3}
                autoComplete="street-address"
                className={`w-full resize-y rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("address") ?? ""}`}
                value={form.address}
                onChange={(event) => update("address", event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-4 sm:max-w-[240px]">
            <Field label="Posta Kodu (opsiyonel)" error={fieldErrors.postalCode}>
              <input
                inputMode="numeric"
                maxLength={5}
                autoComplete="postal-code"
                placeholder="34000"
                className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("postalCode") ?? ""}`}
                value={form.postalCode}
                onChange={(event) =>
                  update("postalCode", event.target.value.replace(/\D/g, ""))
                }
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Sipariş Notu (opsiyonel)" error={fieldErrors.note}>
              <textarea
                rows={2}
                className="w-full resize-y rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring"
                value={form.note}
                onChange={(event) => update("note", event.target.value)}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-heading text-lg font-medium">{texts?.["checkout.invoiceHeading"] ?? "Fatura Bilgileri"}</legend>

          <div className="mt-4 inline-flex rounded-md border border-border p-1" role="group" aria-label="Fatura türü">
            {(
              [
                { value: "INDIVIDUAL", label: "Bireysel" },
                { value: "CORPORATE", label: "Kurumsal" },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={form.invoiceType === option.value}
                onClick={() => update("invoiceType", option.value)}
                className={`rounded px-4 py-1.5 text-sm transition-colors ${
                  form.invoiceType === option.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {form.invoiceType === "INDIVIDUAL" ? (
              <Field label="T.C. Kimlik No (opsiyonel)" error={fieldErrors.tcNumber}>
                <input
                  inputMode="numeric"
                  maxLength={11}
                  autoComplete="off"
                  className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("tcNumber") ?? ""}`}
                  value={form.tcNumber}
                  onChange={(event) =>
                    update("tcNumber", event.target.value.replace(/\D/g, ""))
                  }
                />
              </Field>
            ) : (
              <>
                <Field label="Şirket Ünvanı *" error={fieldErrors.companyName}>
                  <input
                    required
                    className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("companyName") ?? ""}`}
                    value={form.companyName}
                    onChange={(event) => update("companyName", event.target.value)}
                  />
                </Field>
                <Field label="Vergi Dairesi *" error={fieldErrors.taxOffice}>
                  <input
                    required
                    className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("taxOffice") ?? ""}`}
                    value={form.taxOffice}
                    onChange={(event) => update("taxOffice", event.target.value)}
                  />
                </Field>
                <Field label="Vergi Numarası *" error={fieldErrors.taxNumber}>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={11}
                    className={`w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("taxNumber") ?? ""}`}
                    value={form.taxNumber}
                    onChange={(event) =>
                      update("taxNumber", event.target.value.replace(/\D/g, ""))
                    }
                  />
                </Field>
              </>
            )}
          </div>
          <div className="mt-4">
            <Field
              label="Fatura Adresi (opsiyonel — boş bırakılırsa teslimat adresi kullanılır)"
              error={fieldErrors.invoiceAddress}
            >
              <textarea
                rows={2}
                className={`w-full resize-y rounded-md border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring ${inputClass("invoiceAddress") ?? ""}`}
                value={form.invoiceAddress}
                onChange={(event) => update("invoiceAddress", event.target.value)}
              />
            </Field>
          </div>
        </fieldset>

        {orderNotes.length > 0 && (
          <fieldset>
            <legend className="font-heading text-lg font-medium">{texts?.["checkout.notesHeading"] ?? "Sipariş Maddeleri"}</legend>
            <p className="mt-2 text-sm text-muted-foreground">
              {texts?.["checkout.notesHint"] ?? "Sipariş sürecinize dair bilmeniz gereken maddeler:"}
            </p>
            <ul className="mt-3 space-y-2 rounded-md border border-border bg-card p-4">
              {orderNotes.map((note) => (
                <li key={note} className="flex items-start gap-2.5 text-sm">
                  <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </fieldset>
        )}

        {formError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>

      <aside>
        {/* Ödeme yöntemi + buton + yasal onaylar tek panelde: kaydırmadan
            hepsi bir arada görünür. */}
        <div className="lg:sticky lg:top-24">
          <div className="rounded-lg border border-border bg-background">
            <div className="p-5">
              <h2 className="font-heading text-lg font-medium">{texts?.["checkout.summary"] ?? "Sipariş Özeti"}</h2>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {activeItems.map((item) => {
                  const product = productMap.get(item.productId)!;
                  return (
                    <li key={item.productId} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                      <span>
                        {product.name}
                        <span className="block text-xs text-muted-foreground">{item.quantity} adet</span>
                      </span>
                      <span className="shrink-0 font-medium">
                        {formatPrice(effectivePrice(product) * item.quantity)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-medium">{texts?.["cart.total"] ?? "Toplam"}</span>
                <span className="font-heading text-xl">{formatPrice(total)}</span>
              </div>

              <p className="mt-5 mb-2 text-sm font-medium">
                {texts?.["checkout.paymentHeading"] ?? "Ödeme Yöntemi"}
              </p>
              <div className={`grid gap-2 ${cardPaymentEnabled ? "grid-cols-2" : "grid-cols-1"}`}>
                {(cardPaymentEnabled
                  ? ([
                      {
                        value: "CARD",
                        icon: <CreditCard className="size-4" />,
                        title: "Kredi Kartı",
                        description: "3D Secure",
                      },
                      {
                        value: "TRANSFER",
                        icon: <Landmark className="size-4" />,
                        title: "Havale / EFT",
                        description: "Hesap bilgileri",
                      },
                    ] as const)
                  : ([
                      {
                        value: "TRANSFER",
                        icon: <Landmark className="size-4" />,
                        title: "Havale / EFT",
                        description: "Hesap bilgileri",
                      },
                    ] as const)
                ).map((option) => {
                  const selected = form.paymentMethod === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-xs transition-colors ${
                        selected ? "border-accent bg-accent/5" : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={option.value}
                        checked={selected}
                        onChange={() => update("paymentMethod", option.value)}
                        className="mt-0.5 size-3.5 accent-accent"
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          {option.icon}
                          {option.title}
                        </span>
                        <span className="mt-0.5 block text-muted-foreground">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={isPending || isLoading || total === 0}
                className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-md bg-accent text-sm font-medium text-accent-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
              >
                {isPending
                  ? "İşleniyor..."
                  : form.paymentMethod === "CARD"
                    ? texts?.["checkout.submitCard"] ?? "Ödemeye Geç"
                    : texts?.["checkout.submit"] ?? "Sipariş Talebi Oluştur"}
              </button>

              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {form.paymentMethod === "CARD"
                  ? texts?.["checkout.cardNote"] ??
                    "Kart bilgileriniz Nkolay'ın güvenli ödeme sayfasında girilir; sitemizde saklanmaz."
                  : texts?.["checkout.noOnlinePayment"] ??
                    "Havale/EFT seçeneğinde sipariş onayından sonra hesap bilgileri iletilir."}
              </p>
            </div>

            {/* Yasal onaylar — butonun hemen altında, kaydırmadan erişilebilir. */}
            <div className="border-t border-border bg-muted/20 p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                {texts?.["checkout.legalHeading"] ?? "Yasal Onaylar"}
              </p>
              <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1 lg:max-h-none lg:overflow-visible">
                {legalLinks.map((legal) => (
                  <label key={legal.name} className="flex cursor-pointer items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      required
                      checked={form[legal.name]}
                      onChange={(event) => update(legal.name, event.target.checked)}
                      className="mt-0.5 size-3.5 shrink-0 accent-accent"
                    />
                    <span className="text-muted-foreground">
                      <LegalModal slug={legal.slug} label={legal.label} summary={summary} />{" "}
                      {texts?.["checkout.acceptSuffix"] ?? "okudum ve kabul ediyorum."}{" "}
                      <Link
                        href={legal.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="whitespace-nowrap text-[11px] text-muted-foreground/70 underline underline-offset-4 hover:text-foreground"
                      >
                        (yeni sekmede aç)
                      </Link>
                    </span>
                  </label>
                ))}

                <label className="flex cursor-pointer items-start gap-2 border-t border-border pt-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.acceptMarketing}
                    onChange={(event) => update("acceptMarketing", event.target.checked)}
                    className="mt-0.5 size-3.5 shrink-0 accent-accent"
                  />
                  <span className="text-muted-foreground">
                    {texts?.["checkout.acceptMarketing"] ??
                      "Kampanya, indirim ve yeni ürünler hakkında e-posta/SMS ile bilgilendirilmek istiyorum. (Opsiyonel)"}
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </aside>
      </form>
    </>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-muted-foreground">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-destructive">{error}</span>}
    </label>
  );
}
