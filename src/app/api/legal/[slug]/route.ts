import { NextResponse, type NextRequest } from "next/server";

import { sanitizeCmsContent } from "@/lib/cms";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ALLOWED_SLUGS = new Set([
  "on-bilgilendirme",
  "mesafeli-satis-sozlesmesi",
  "kvkk",
  "gizlilik-politikasi",
  "teslimat-ve-iade",
  "cerez-politikasi",
  "kullanim-kosullari",
  "kvkk-basvuru",
]);

/**
 * Checkout'taki sözleşme modal'i için yasal metin. Sanitize edilmiş HTML döner.
 * Yalnızca bilinen yasal slug'lar okunabilir.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  if (!ALLOWED_SLUGS.has(slug)) {
    return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  }

  const page = await prisma.cmsPage.findFirst({
    where: { slug, active: true },
    select: { title: true, content: true, updatedAt: true },
  });

  if (!page) {
    return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  }

  return NextResponse.json(
    {
      title: page.title,
      html: sanitizeCmsContent(page.content),
      updatedAt: page.updatedAt.toISOString(),
    },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
