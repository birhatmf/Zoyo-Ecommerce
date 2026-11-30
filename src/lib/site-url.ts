import "server-only";

import type { NextRequest } from "next/server";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);

function isLoopbackHost(host: string): boolean {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  return LOOPBACK_HOSTS.has(hostname);
}

/**
 * Sitenin dışarıdan erişilen kök adresi.
 *
 * Neden gerekli: uygulama Nginx'in arkasında localhost:PORT üzerinde çalışıyor.
 * İstek tabanlı `nextUrl.origin` (veya `host` başlığı) Nginx `Host` başlığını
 * olduğu gibi iletmediğinde `localhost:4070` gibi iç adres döndürür ve
 * kullanıcı ödeme sonrası iç adrese yönlendirilir. Bu yüzden yönlendirme ve
 * bankaya bildirilen dönüş adresleri her zaman yapılandırılmış public adresten
 * üretilir.
 */
export function getConfiguredSiteOrigin(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "";
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/**
 * Yönlendirme için güvenli kök adres.
 * Sıra: yapılandırılmış public adres → isteğin kendi origin'i.
 *
 * `X-Forwarded-Host` / `X-Forwarded-Proto` başlıklarına BİLEREK güvenilmez:
 * bunlar istemci tarafından gönderilebilir ve ödeme dönüşünün saldırgan
 * alan adına yönlendirilmesine (açık yönlendirme / kimlik avı) yol açabilir.
 * Üretimde `NEXT_PUBLIC_SITE_URL` mutlaka tanımlanmalıdır.
 */
export function resolvePublicBaseUrl(request: NextRequest): string {
  const configured = getConfiguredSiteOrigin();
  if (configured) return configured;

  const url = request.nextUrl;
  if (url.hostname && !isLoopbackHost(url.hostname)) {
    return `${url.protocol}//${url.host}`;
  }

  if (process.env.NODE_ENV === "production") {
    // Yapılandırma eksik: kullanıcıyı iç adrese göndermektense açıkça logla.
    console.error(
      "[site-url] NEXT_PUBLIC_SITE_URL tanımlı değil; yönlendirme için istek origin'i kullanılıyor:",
      url.origin,
    );
  }

  return url.origin;
}
