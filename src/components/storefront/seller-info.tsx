import { getSiteSettings } from "@/lib/settings";

// Yasal metinlerde "SATICI" tanımı için kullanılan canlı şirket künyesi.
// Değerler admin panelden (Ayarlar → Künye & Yasal) gelir.
export async function SellerInfo() {
  const settings = await getSiteSettings();

  const rows: { label: string; value: string }[] = [
    { label: "Ticari Unvan", value: settings.companyLegalName },
    { label: "Adres", value: settings.address === "-" ? "" : settings.address },
    { label: "MERSİS No", value: settings.mersisNo },
    {
      label: "Vergi Dairesi / No",
      value: [settings.taxOffice, settings.taxNumber].filter(Boolean).join(" / "),
    },
    { label: "Telefon", value: settings.phone },
    { label: "E-posta", value: settings.email },
    { label: "KEP Adresi", value: settings.kepAddress },
  ].filter((row) => Boolean(row.value));

  if (rows.length === 0) return null;

  return (
    <div className="mt-8 rounded-md border border-border bg-card p-5">
      <p className="text-xs font-medium tracking-wide text-foreground uppercase">
        Satıcı Bilgileri
      </p>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{row.label}</dt>
            <dd className="break-words text-foreground">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
