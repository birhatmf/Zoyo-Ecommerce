import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/prisma";

import { DEFAULT_INSTALLMENTS, formatInstallments, parseInstallments } from "./constants";
import { decryptSecret, encryptSecret, isEncrypted } from "./secret";

// NkolayPos (Paynkolay) yapılandırması.
// Öncelik: admin panelinden girilen veritabanı değerleri → env değişkenleri.
// Panelden girilen değerler şifreli saklanır; hiçbir değer NEXT_PUBLIC_
// önekiyle istemciye açılmaz.

export type NkolayConfig = {
  baseUrl: string;
  sx: string;
  sxCancel: string;
  sxList: string;
  secretKey: string;
  agentCode: string;
  merchantCustomerNo: string;
  /** Kartla ödeme açık mı? Kapalıysa yalnızca havale/EFT sunulur. */
  cardPaymentEnabled: boolean;
  /** Sunulacak taksit sayıları (1 = tek çekim). Oranlar banka panelinde. */
  installments: number[];
};

export type NkolaySettingsView = {
  baseUrl: string;
  hasSx: boolean;
  sxMasked: string;
  hasSxCancel: boolean;
  sxCancelMasked: string;
  hasSxList: boolean;
  sxListMasked: string;
  hasSecretKey: boolean;
  secretKeyMasked: string;
  agentCode: string;
  merchantCustomerNo: string;
  cardPaymentEnabled: boolean;
  installments: number[];
  installmentsText: string;
  /** Ayarlar panelden mi geliyor, yoksa env'den mi? */
  source: "database" | "environment" | "none";
  /** Test/canlı ortam ayrımı için kullanıcıya gösterilir. */
  isTestEnvironment: boolean;
};

// --- Setting anahtarları (site_settings tablosunda tutulur) ---
export const NKOLAY_SETTING_KEYS = {
  baseUrl: "nkolayBaseUrl",
  sx: "nkolaySx",
  sxCancel: "nkolaySxCancel",
  sxList: "nkolaySxList",
  secretKey: "nkolaySecretKey",
  agentCode: "nkolayAgentCode",
  merchantCustomerNo: "nkolayMerchantCustomerNo",
  cardPaymentEnabled: "nkolayCardPaymentEnabled",
  installments: "nkolayInstallments",
} as const;

// Bilinen ortam adresleri. Token'lar ortama özeldir: test ortamı canlı
// token'ını reddeder (LOGIN04) ve tersi de geçerlidir.
export { NKOLAY_LIVE_URL, NKOLAY_TEST_URL } from "./constants";

export type NkolaySettingKey =
  (typeof NKOLAY_SETTING_KEYS)[keyof typeof NKOLAY_SETTING_KEYS];

// Şifrelenerek saklanan alanlar.
export const NKOLAY_SECRET_KEYS: readonly NkolaySettingKey[] = [
  NKOLAY_SETTING_KEYS.sx,
  NKOLAY_SETTING_KEYS.sxCancel,
  NKOLAY_SETTING_KEYS.sxList,
  NKOLAY_SETTING_KEYS.secretKey,
];

async function readStoredSettings(): Promise<Record<string, string>> {
  const rows = await prisma.siteSetting.findMany({
    where: { key: { in: Object.values(NKOLAY_SETTING_KEYS) } },
  });
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

function decodeSecret(value: string | undefined): string {
  if (!value) return "";
  try {
    return decryptSecret(value).trim();
  } catch {
    // AUTH_SECRET değişmişse eski şifre çözülemez; boş kabul edilir.
    return "";
  }
}

/**
 * Çözülmüş yapılandırma. İstek başına bir kez okunur (React cache).
 * DB'de eksik olan alanlar env'den tamamlanır.
 */
export const getNkolayConfig = cache(async (): Promise<NkolayConfig> => {
  const stored = await readStoredSettings();

  const baseUrl =
    stored[NKOLAY_SETTING_KEYS.baseUrl]?.trim() ||
    process.env.NKOLAY_BASE_URL?.trim() ||
    "";
  const sx =
    decodeSecret(stored[NKOLAY_SETTING_KEYS.sx]) || process.env.NKOLAY_SX?.trim() || "";
  const sxCancel =
    decodeSecret(stored[NKOLAY_SETTING_KEYS.sxCancel]) ||
    process.env.NKOLAY_SX_CANCEL?.trim() ||
    "";
  const sxList =
    decodeSecret(stored[NKOLAY_SETTING_KEYS.sxList]) ||
    process.env.NKOLAY_SX_LIST?.trim() ||
    "";
  const secretKey =
    decodeSecret(stored[NKOLAY_SETTING_KEYS.secretKey]) ||
    process.env.NKOLAY_SECRET_KEY?.trim() ||
    "";
  const agentCode =
    stored[NKOLAY_SETTING_KEYS.agentCode]?.trim() ||
    process.env.NKOLAY_AGENT_CODE?.trim() ||
    "";
  const merchantCustomerNo =
    stored[NKOLAY_SETTING_KEYS.merchantCustomerNo]?.trim() ||
    process.env.NKOLAY_MERCHANT_CUSTOMER_NO?.trim() ||
    "";

  // Varsayılan: kart ödemesi açık (ayar hiç yazılmamışsa mevcut davranış korunur).
  const cardPaymentEnabled = stored[NKOLAY_SETTING_KEYS.cardPaymentEnabled] !== "false";
  const installments = parseInstallments(
    stored[NKOLAY_SETTING_KEYS.installments] ?? formatInstallments(DEFAULT_INSTALLMENTS),
  );

  return {
    baseUrl,
    sx,
    sxCancel,
    sxList,
    secretKey,
    agentCode,
    merchantCustomerNo,
    cardPaymentEnabled,
    installments,
  };
});

/** Zorunlu alanlar dolu mu? Değilse hata fırlatır. */
export async function requireNkolayConfig(): Promise<NkolayConfig> {
  const config = await getNkolayConfig();
  if (!config.baseUrl || !config.sx || !config.secretKey) {
    throw new Error(
      "Nkolay yapılandırması eksik: ödeme adresi, token (sx) ve merchant secret key zorunludur.",
    );
  }
  return config;
}

export async function isNkolayConfigured(): Promise<boolean> {
  const config = await getNkolayConfig();
  return Boolean(config.baseUrl && config.sx && config.secretKey);
}

/**
 * Admin ayar ekranı için görünüm modeli. Sırlar maskelenir — düz metin
 * hiçbir zaman sunucudan istemciye gönderilmez.
 */
export async function getNkolaySettingsView(): Promise<NkolaySettingsView> {
  const stored = await readStoredSettings();
  const config = await getNkolayConfig();

  const hasStoredConfig = Boolean(
    stored[NKOLAY_SETTING_KEYS.baseUrl] || stored[NKOLAY_SETTING_KEYS.sx],
  );
  const hasEnvConfig = Boolean(process.env.NKOLAY_SX?.trim());

  return {
    baseUrl: config.baseUrl,
    hasSx: Boolean(config.sx),
    sxMasked: config.sx ? maskForDisplay(config.sx) : "",
    hasSxCancel: Boolean(config.sxCancel),
    sxCancelMasked: config.sxCancel ? maskForDisplay(config.sxCancel) : "",
    hasSxList: Boolean(config.sxList),
    sxListMasked: config.sxList ? maskForDisplay(config.sxList) : "",
    hasSecretKey: Boolean(config.secretKey),
    secretKeyMasked: config.secretKey ? maskForDisplay(config.secretKey) : "",
    agentCode: config.agentCode,
    merchantCustomerNo: config.merchantCustomerNo,
    cardPaymentEnabled: config.cardPaymentEnabled,
    installments: config.installments,
    installmentsText: formatInstallments(config.installments),
    source: hasStoredConfig ? "database" : hasEnvConfig ? "environment" : "none",
    isTestEnvironment: /test/i.test(config.baseUrl),
  };
}

function maskForDisplay(value: string): string {
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

/**
 * Ayarları kaydeder. Boş gönderilen sır alanları mevcut değeri KORUR —
 * admin, maskelenmiş alanı her seferinde yeniden yazmak zorunda kalmaz.
 */
export async function saveNkolaySettings(input: {
  baseUrl: string;
  sx?: string;
  sxCancel?: string;
  sxList?: string;
  secretKey?: string;
  agentCode?: string;
  merchantCustomerNo?: string;
  cardPaymentEnabled?: boolean;
  installments?: number[];
  clearSecrets?: boolean;
}): Promise<void> {
  const upserts: { key: string; value: string }[] = [
    { key: NKOLAY_SETTING_KEYS.baseUrl, value: input.baseUrl.trim() },
    { key: NKOLAY_SETTING_KEYS.agentCode, value: (input.agentCode ?? "").trim() },
    {
      key: NKOLAY_SETTING_KEYS.merchantCustomerNo,
      value: (input.merchantCustomerNo ?? "").trim(),
    },
    {
      key: NKOLAY_SETTING_KEYS.cardPaymentEnabled,
      value: input.cardPaymentEnabled === false ? "false" : "true",
    },
    {
      key: NKOLAY_SETTING_KEYS.installments,
      value: formatInstallments(
        input.installments && input.installments.length > 0
          ? input.installments
          : [1],
      ),
    },
  ];

  const secretPairs: { key: NkolaySettingKey; value?: string }[] = [
    { key: NKOLAY_SETTING_KEYS.sx, value: input.sx },
    { key: NKOLAY_SETTING_KEYS.sxCancel, value: input.sxCancel },
    { key: NKOLAY_SETTING_KEYS.sxList, value: input.sxList },
    { key: NKOLAY_SETTING_KEYS.secretKey, value: input.secretKey },
  ];

  if (input.clearSecrets) {
    for (const pair of secretPairs) {
      upserts.push({ key: pair.key, value: "" });
    }
  } else {
    for (const pair of secretPairs) {
      const value = pair.value?.trim();
      if (!value) continue; // boş = mevcut değeri koru
      upserts.push({ key: pair.key, value: encryptSecret(value) });
    }
  }

  for (const { key, value } of upserts) {
    await prisma.siteSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }
}

/**
 * CSP `form-action` için izin verilen ödeme origin'leri.
 * Proxy her istekte çalıştığı için burada DB okunmaz; bilinen test ve canlı
 * adresleri sabittir. Özel bir adres kullanılıyorsa env ile eklenebilir.
 */
export function nkolayFormOrigins(): string[] {
  const origins = new Set<string>([
    "https://paynkolay.nkolayislem.com.tr",
    "https://paynkolaytest.nkolayislem.com.tr",
  ]);

  const extra = process.env.NKOLAY_FORM_ORIGIN?.trim();
  if (extra) {
    try {
      origins.add(new URL(extra).origin);
    } catch {
      // Geçersiz env değeri yok sayılır.
    }
  }

  return [...origins];
}

/** env'den gelen değerin şifreli olup olmadığını kontrol eder (test/CLI için). */
export function isStoredSecret(value: string): boolean {
  return isEncrypted(value);
}
