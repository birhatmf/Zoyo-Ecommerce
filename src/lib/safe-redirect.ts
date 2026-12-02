// Açık yönlendirme (open redirect) koruması.
//
// Basit bir `value.startsWith("/") && !value.startsWith("//")` kontrolü YETERLİ
// DEĞİLDİR: ters bölü işareti WHATWG URL çözümlemesinde eğik çizgiye dönüşür.
//
//   new URL("/\\evil.com", "https://site.com")  →  https://evil.com/
//
// Bu yüzden değer sabit bir origin'e göre çözümlenir ve origin'in değişmediği
// doğrulanır. Ters bölü, kontrol karakterleri ve şema içeren değerler reddedilir.

const FALLBACK_ORIGIN = "https://internal.invalid";

/**
 * Yalnızca aynı origin'e çözümlenen göreli yolu döndürür; aksi halde null.
 *
 * @param value      Kullanıcıdan gelen yönlendirme hedefi (query/FormData).
 * @param baseOrigin Uygulamanın güvenilen origin'i (örn. https://site.com).
 */
export function safeRedirectPath(
  value: unknown,
  baseOrigin: string = FALLBACK_ORIGIN,
): string | null {
  if (typeof value !== "string") return null;

  const candidate = value.trim();
  if (candidate.length === 0) return null;

  // Ters bölü (Windows yolu / tarayıcı normalizasyonu), kontrol karakterleri
  // ve satır sonları kesinlikle kabul edilmez.
  if (/[\\\u0000-\u001f\u007f]/.test(candidate)) return null;

  // Mutlak URL veya şema içeren değerler (javascript:, data:, //host) reddedilir.
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;

  let base: URL;
  try {
    base = new URL(baseOrigin);
  } catch {
    return null;
  }

  let resolved: URL;
  try {
    resolved = new URL(candidate, base);
  } catch {
    return null;
  }

  // Origin değiştiyse dışarıya yönlendirme girişimidir.
  if (resolved.origin !== base.origin) return null;

  // Normalleştirme sonrası yol hâlâ "//" ile başlayabiliyor (örn. "/..//evil.com"
  // → "//evil.com"). Tarayıcı bunu protokol-göreli URL sayacağı için reddedilir.
  if (resolved.pathname.startsWith("//")) return null;

  // Yalnızca yol + sorgu + hash döndür (şema/host asla taşınmaz).
  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}
