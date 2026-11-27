import type { NextConfig } from "next";

// Next/Image'in uzaktan çekebileceği hostname'ler.
// Virgülle ayrılmış env değişkeninden okunur, aksi halde yalnızca aynı origin
// kabul edilir (remote pattern boş). Yanlışlıkla "**" gibi joker değerler
// kabul edilmez.
const allowedImageHosts = (process.env.NEXT_IMAGE_REMOTE_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter((host) => host.length > 0 && host !== "*" && host !== "**");

const nextConfig: NextConfig = {
  // Yasal sayfaların şartnamedeki eski adlarından güncel adreslere kalıcı
  // yönlendirme. Mevcut URL'ler ve footer linkleri değişmez.
  async redirects() {
    return [
      {
        source: "/on-bilgilendirme-formu",
        destination: "/on-bilgilendirme",
        permanent: true,
      },
      {
        source: "/iptal-iade-ve-teslimat",
        destination: "/teslimat-ve-iade",
        permanent: true,
      },
      {
        source: "/gizlilik-ve-cerez-politikasi",
        destination: "/gizlilik-politikasi",
        permanent: true,
      },
    ];
  },
  // Güvenlik başlıkları: tüm yanıtlar için statik değerler.
  // CSP, istek başına nonce gerektirdiğinden src/proxy.ts'te ayarlanır.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      // saveImage artık dosya başına 10MB kabul ediyor; çoklu seçimde toplam
      // gövde bu sınırı aşabildiği için multipart için geniş pay bırakılır.
      // (nginx tarafında da client_max_body_size eşleşmeli.)
      bodySizeLimit: "64mb",
    },
  },
  images: {
    // AVIF destekleyen tarayıcılara AVIF, diğerlerine WebP sunulur.
    formats: ["image/avif", "image/webp"],
    // Yüklenen görseller değişmez (immutable) kabul edilir; optimize edilmiş
    // kopyalar uzun süre önbellekte kalır.
    minimumCacheTTL: 31536000,
    remotePatterns: allowedImageHosts.map((hostname) => ({
      protocol: "https",
      hostname,
    })),
  },
};

export default nextConfig;
