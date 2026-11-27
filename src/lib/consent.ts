export const CONSENT_COOKIE = "pinkhome_consent";
export const CONSENT_VERSION = 1;
export const CONSENT_EVENT = "pinkhome:consent-open";
export const CONSENT_CHANGED_EVENT = "pinkhome:consent-changed";

// Zorunlu çerezler (oturum, sepet, güvenlik) her zaman açıktır; kullanıcı
// rızası gerektirmez. Analitik ve pazarlama çerezleri varsayılan olarak kapalı.
export type ConsentState = {
  version: number;
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
};

export const DEFAULT_CONSENT: ConsentState = {
  version: CONSENT_VERSION,
  necessary: true,
  analytics: false,
  marketing: false,
  updatedAt: "",
};

const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function parseConsent(raw: string | null | undefined): ConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<ConsentState>;
    if (parsed.version !== CONSENT_VERSION) return null;
    return {
      version: CONSENT_VERSION,
      necessary: true,
      analytics: parsed.analytics === true,
      marketing: parsed.marketing === true,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
    };
  } catch {
    return null;
  }
}

export function readConsent(): ConsentState | null {
  return parseConsent(readConsentRaw());
}

// useSyncExternalStore için ham çerez değeri (sunucuda undefined döner).
export function readConsentRaw(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${CONSENT_COOKIE}=`));
  return match ? match.slice(CONSENT_COOKIE.length + 1) : null;
}

export function subscribeConsent(callback: () => void): () => void {
  window.addEventListener(CONSENT_CHANGED_EVENT, callback);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, callback);
}

export function writeConsent(
  choice: Pick<ConsentState, "analytics" | "marketing">,
): ConsentState {
  const value: ConsentState = {
    version: CONSENT_VERSION,
    necessary: true,
    analytics: choice.analytics,
    marketing: choice.marketing,
    updatedAt: new Date().toISOString(),
  };
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(value))}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: value }));
  return value;
}

// Footer'daki "Çerez Tercihleri" bağlantısı banner'ı yeniden açar.
export function openConsentBanner() {
  window.dispatchEvent(new Event(CONSENT_EVENT));
}
