import Image from "next/image";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";

import { mapsUrl, telUrl, whatsappUrl } from "@/lib/format";
import { getSiteSettings } from "@/lib/settings";
import { getStorefrontText } from "@/lib/storefront-text";
import { getFooterLinkGroups } from "@/services/content.service";
import { CookiePreferencesLink } from "@/components/storefront/cookie-preferences-link";

const socials = [
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "youtube", label: "YouTube" },
] as const;

export async function Footer() {
  const [settings, groups, contactHeading] = await Promise.all([
    getSiteSettings(),
    getFooterLinkGroups(),
    getStorefrontText("footer.contactHeading"),
  ]);

  const siteName = settings.siteName || "Pink Home";

  const parsedFooterLogoHeight = Number.parseInt(settings.footerLogoHeight ?? "", 10);
  const footerLogoHeight = Number.isFinite(parsedFooterLogoHeight)
    ? Math.min(160, Math.max(16, parsedFooterLogoHeight))
    : 40;

  const address = settings.address !== "-" ? settings.address : "";
  const mapHref = mapsUrl(address, settings.mapUrl);

  // ETK gereği footer'da yer alması gereken şirket künyesi.
  const imprint = [
    settings.companyLegalName,
    settings.mersisNo && `MERSİS: ${settings.mersisNo}`,
    settings.taxOffice && settings.taxNumber
      ? `VD: ${settings.taxOffice} / ${settings.taxNumber}`
      : settings.taxNumber
        ? `Vergi No: ${settings.taxNumber}`
        : settings.taxOffice
          ? `Vergi Dairesi: ${settings.taxOffice}`
          : "",
    settings.kepAddress && `KEP: ${settings.kepAddress}`,
  ].filter(Boolean) as string[];

  return (
    <footer className="mt-auto border-t border-border bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <div className="font-heading text-lg font-medium tracking-[0.18em] uppercase">
            {settings.footerLogoUrl ? (
              <Image
                src={settings.footerLogoUrl}
                alt={siteName}
                width={240}
                height={footerLogoHeight}
                style={{ height: `${footerLogoHeight}px` }}
                className="w-auto object-contain brightness-0 invert"
              />
            ) : (
              settings.siteShortName || siteName
            )}
          </div>
          {settings.siteDescription && (
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-primary-foreground/70">
              {settings.siteDescription}
            </p>
          )}
          {settings.instagram || settings.facebook || settings.youtube ? (
            <div className="mt-6 flex items-center gap-5">
              {socials.map(
                ({ key, label }) =>
                  settings[key] && (
                    <a
                      key={key}
                      href={settings[key]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-primary-foreground/70 transition-colors hover:text-primary-foreground"
                    >
                      {label}
                    </a>
                  ),
              )}
            </div>
          ) : null}
        </div>

        {groups.length > 0 && (
          <div>
            {groups.map((group, index) => (
              <div key={group.id} className={index > 0 ? "mt-8" : undefined}>
                <p className="text-sm font-medium tracking-wide">{group.title}</p>
                <ul className="mt-3 space-y-2.5">
                  {group.links.map((link) => (
                    <li key={link.id}>
                      <Link
                        href={link.url}
                        className="text-sm text-primary-foreground/70 transition-colors hover:text-primary-foreground"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div>
          <p className="text-sm font-medium tracking-wide">{contactHeading}</p>
          <ul className="mt-3 space-y-3 text-sm text-primary-foreground/70">
            {address && (
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0" />
                {mapHref ? (
                  <a
                    href={mapHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors hover:text-primary-foreground"
                  >
                    {address}
                  </a>
                ) : (
                  <span>{address}</span>
                )}
              </li>
            )}
            {settings.phone && (
              <li>
                <a href={telUrl(settings.phone)} className="flex items-center gap-2.5 transition-colors hover:text-primary-foreground">
                  <Phone className="size-4 shrink-0" />
                  <span>{settings.phone}</span>
                </a>
              </li>
            )}
            {settings.whatsapp && (
              <li>
                <a
                  href={whatsappUrl(settings.whatsapp, "Merhaba, bilgi almak istiyorum.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 transition-colors hover:text-primary-foreground"
                >
                  <MessageCircle className="size-4 shrink-0" />
                  <span>WhatsApp: {settings.whatsapp}</span>
                </a>
              </li>
            )}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`} className="flex items-center gap-2.5 transition-colors hover:text-primary-foreground">
                  <Mail className="size-4 shrink-0" />
                  <span>{settings.email}</span>
                </a>
              </li>
            )}
            {settings.workingHours && (
              <li className="text-primary-foreground/60">{settings.workingHours}</li>
            )}
          </ul>
        </div>

        <div>
          <p className="text-sm font-medium tracking-wide">Güvenli Alışveriş</p>
          <div className="mt-3 space-y-4">
            {settings.paymentLogosUrl && (
              <div>
                <Image
                  src={settings.paymentLogosUrl}
                  alt={settings.paymentProvider
                    ? `${settings.paymentProvider} ile güvenli ödeme`
                    : "Kabul edilen ödeme yöntemleri"}
                  width={220}
                  height={40}
                  className="h-auto w-[180px] object-contain"
                />
              </div>
            )}
            {settings.paymentProvider && (
              <p className="text-xs text-primary-foreground/60">
                Ödemeler {settings.paymentProvider} altyapısı ve 3D Secure ile
                güvenle alınır.
              </p>
            )}
            {settings.etbisUrl || settings.etbisQrUrl ? (
              <div className="flex items-center gap-3">
                {settings.etbisQrUrl && (
                  <Image
                    src={settings.etbisQrUrl}
                    alt="ETBİS kayıt doğrulama karekodu"
                    width={64}
                    height={64}
                    className="size-16 rounded bg-white p-1"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium">ETBİS Kaydı</p>
                  {settings.etbisUrl && (
                    <a
                      href={settings.etbisUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary-foreground/70 underline-offset-4 transition-colors hover:text-primary-foreground hover:underline"
                    >
                      Doğrulama bilgilerini görüntüle
                    </a>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
          {imprint.length > 0 && (
            <p className="text-xs text-primary-foreground/40">{imprint.join(" · ")}</p>
          )}
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-primary-foreground/50">
              {settings.footerCopyright || `© ${new Date().getFullYear()} ${siteName}`}
            </p>
            <CookiePreferencesLink className="self-start text-xs text-primary-foreground/50 underline-offset-4 transition-colors hover:text-primary-foreground sm:self-auto" />
          </div>
        </div>
      </div>
    </footer>
  );
}
