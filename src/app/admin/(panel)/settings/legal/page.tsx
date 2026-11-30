import type { Metadata } from "next";
import Link from "next/link";

import { uploadSettingImageAction } from "@/app/admin/(panel)/settings/actions";
import { SettingsForm } from "@/components/admin/settings-form";
import type { SettingsField } from "@/components/admin/settings-form";
import { NkolaySettingsForm } from "@/components/admin/nkolay-settings-form";
import { getNkolaySettingsView } from "@/lib/nkolay/config";
import { getSiteSettings, pickSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Künye & Yasal" };

const fields: SettingsField[] = [
  {
    name: "companyLegalName",
    label: "Ticari Unvan",
    hint: "ETK gereği footer'da görünür. Örn. Pink Home Mobilya Ltd. Şti.",
  },
  { name: "mersisNo", label: "MERSİS No" },
  { name: "taxOffice", label: "Vergi Dairesi" },
  { name: "taxNumber", label: "Vergi No" },
  { name: "kepAddress", label: "KEP Adresi", hint: "Örn. pinkhome@hs01.kep.tr" },
  {
    name: "kvkkEmail",
    label: "KVKK Başvuru E-postası",
    placeholder: "kvkk@pinkhometr.com.tr",
    hint: "Boş bırakılırsa iletişim e-postası kullanılır.",
  },
  {
    name: "footerCopyright",
    label: "Footer Telif Metni",
    type: "textarea",
    hint: "Boşsa otomatik olarak © YIL Firma Adı yazılır.",
  },
  {
    name: "etbisUrl",
    label: "ETBİS Doğrulama Linki",
    placeholder: "https://etbis.ticaret.gov.tr/...",
  },
  { name: "etbisQrUrl", label: "ETBİS Karekodu (QR)", type: "media" },
  {
    name: "paymentProvider",
    label: "Ödeme Kuruluşu",
    placeholder: "Nkolay",
    hint: "Footer'da 'Ödemeler X altyapısı ve 3D Secure ile alınır' metninde kullanılır.",
  },
  {
    name: "paymentLogosUrl",
    label: "Ödeme Yöntemi Logoları",
    type: "media",
    hint: "Visa / Mastercard / Troy / 3D Secure logolarını tek görselde yükleyin.",
  },
];

export default async function AdminLegalSettingsPage() {
  const [settings, nkolayView] = await Promise.all([
    getSiteSettings(),
    getNkolaySettingsView(),
  ]);

  return (
    <div className="max-w-3xl">
      <Link
        href="/admin/settings"
        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        ← Ayarlar
      </Link>
      <h1 className="mt-1 font-heading text-xl font-medium">Künye & Yasal</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        ETK künyesi, ETBİS doğrulaması ve ödeme bilgileri. Buradaki alanlar
        footer&apos;da otomatik görünür. Yasal metinlerin kendisi İçerik →
        Sayfalar bölümünden düzenlenir.
      </p>
      <div className="mt-6">
        <SettingsForm
          fields={fields}
          defaults={pickSettings(settings, fields.map((field) => field.name))}
          uploadAction={uploadSettingImageAction}
        />
      </div>

      <section className="mt-10 rounded-md border border-border bg-card p-5">
        <h2 className="font-heading text-base font-medium">Sanal POS — Nkolay</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Ödeme kuruluşundan aldığınız token ve merchant secret key değerleri.
          Bunlar şifrelenerek saklanır ve istemciye asla gönderilmez. Kayıtlı
          değerler maskelenmiş gösterilir; yalnızca değiştirmek istediğiniz
          alanı doldurmanız yeterlidir.
        </p>
        <div className="mt-5">
          <NkolaySettingsForm view={nkolayView} />
        </div>
      </section>

      <div className="mt-8 rounded-md border border-border bg-card p-5">
        <h2 className="text-sm font-medium">Yasal sayfalar</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          KVKK, gizlilik, mesafeli satış, teslimat, ön bilgilendirme, çerez
          politikası, kullanım koşulları ve KVKK başvuru metinleri.
        </p>
        <Link
          href="/admin/content/pages"
          className="mt-3 inline-flex h-9 items-center rounded-md border border-border px-4 text-sm font-medium transition-colors hover:bg-muted"
        >
          Sayfaları Yönet →
        </Link>
      </div>
    </div>
  );
}
