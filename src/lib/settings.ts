import { cache } from "react";
import { prisma } from "@/lib/prisma";

export type SiteSettings = Record<string, string>;

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const rows = await prisma.siteSetting.findMany();
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
});

/**
 * İstemci bileşenlerine aktarılacak ayarları beyaz listeye indirger.
 * `site_settings` tablosunda sanal POS anahtarları gibi hassas kayıtlar da
 * bulunduğu için tüm tablo asla client component prop'u olarak geçilmez.
 */
export function pickSettings(
  settings: SiteSettings,
  keys: readonly string[],
): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const key of keys) {
    picked[key] = settings[key] ?? "";
  }
  return picked;
}

export async function getSetting(
  key: string,
  fallback = "",
): Promise<string> {
  const settings = await getSiteSettings();
  return settings[key] || fallback;
}
