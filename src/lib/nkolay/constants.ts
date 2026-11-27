// Nkolay için istemci ve sunucu tarafında birlikte kullanılan sabitler.
// Bu dosya `server-only` içermez: admin formu ortam seçimini buradan yapar.

// Token'lar ortama özeldir: test ortamı canlı token'ını reddeder (LOGIN04),
// canlı ortam da test token'ını reddeder.
export const NKOLAY_TEST_URL = "https://paynkolaytest.nkolayislem.com.tr/Vpos";
export const NKOLAY_LIVE_URL = "https://paynkolay.nkolayislem.com.tr/Vpos";

export type NkolayEnvironment = "test" | "live";

export function nkolayEnvironmentOf(baseUrl: string): NkolayEnvironment | null {
  if (baseUrl === NKOLAY_TEST_URL) return "test";
  if (baseUrl === NKOLAY_LIVE_URL) return "live";
  return null;
}
