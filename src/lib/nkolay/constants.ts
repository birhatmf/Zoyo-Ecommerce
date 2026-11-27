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

// --- Taksit ---
// Not: Taksit BAŞINA ORAN/VADE FARKI Nkolay üye işyeri panelinde tanımlanır.
// Biz yalnızca hangi taksit sayılarının sunulacağını seçeriz ve seçileni
// `instalments` parametresiyle bankaya göndeririz. Oranlar ödeme sayfasında
// banka tarafından hesaplanıp gösterilir.

export const DEFAULT_INSTALLMENTS = [1, 3, 6, 9, 12];

/** "1,3,6" veya "1, 3, 6" → [1,3,6] (tekilleştirilmiş, sıralı, 1..24 arası). */
export function parseInstallments(value: string | undefined | null): number[] {
  if (!value) return [1];
  const numbers = value
    .split(",")
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 24);
  const unique = [...new Set(numbers)].sort((a, b) => a - b);
  return unique.length > 0 ? unique : [1];
}

export function formatInstallments(list: number[]): string {
  return [...new Set(list)].sort((a, b) => a - b).join(",");
}

export function installmentLabel(count: number): string {
  return count === 1 ? "Tek çekim" : `${count} taksit`;
}
