import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

import { LEGAL_FOOTER_LINKS, LEGAL_PAGES } from "../prisma/legal-content";

// Idempotent uygulama script'i:
//  1) Yasal CMS sayfalarını gerçek metinlerle doldurur (placeholder içerik varsa).
//  2) Footer "Yasal" grubuna eksik yasal linkleri ekler.
//  3) site_settings içindeki eski marka değerlerini (Zoyo) Pink Home'a çevirir.
//
// Kullanım:  npx tsx scripts/apply-legal-compliance.ts
//            npx tsx scripts/apply-legal-compliance.ts --force   (içerik üzerine yazar)

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const FORCE = process.argv.includes("--force");
const PLACEHOLDER_MARKERS = ["buraya gelir", "içeriği buraya", "lorem ipsum"];

// Yasal metinlerde satıcı tarafında kalan yer tutucular. Alıcı/ürün
// bilgileri sipariş bazında doldurulacağı için bunlara dokunulmaz.
const SELLER_PLACEHOLDERS: Record<string, string> = {
  "[Şirket e-posta adresi]": "info@pinkhometr.com.tr",
  "[İnternet sitesi adresi]": "https://pinkhometr.com.tr",
  "[KVKK başvuruları için kullanılacak e-posta veya KEP adresi]":
    "kvkk@pinkhometr.com.tr",
  "[KVKK başvuruları için e-posta adresi]": "kvkk@pinkhometr.com.tr",
  "[KVKK başvuru e-posta adresi]": "kvkk@pinkhometr.com.tr",
  "[Cayma ve iade başvuruları için e-posta adresi]": "info@pinkhometr.com.tr",
  "[İade başvurusu e-posta adresi]": "info@pinkhometr.com.tr",
  "[Şirket telefon numarası]": "+90 542 506 52 33",
  "[E-posta adresi]": "info@pinkhometr.com.tr",
  "[Telefon numarası]": "+90 542 506 52 33",
  "[Varsa KEP adresi]": "kayıtlı KEP adresi bulunmamaktadır",
};

// Boş veya yer tutucu ("-") olan künye ayarları mevcut bilgilerle doldurulur.
// Mevcut değerler asla ezilmez.
const IMPRINT_DEFAULTS: Record<string, string> = {
  companyLegalName:
    "PİNK HOME MOBİLYA PAZARLAMA SANAYİ VE TİCARET LİMİTED ŞİRKETİ",
  taxOffice: "Çeşme",
  taxNumber: "7300784576",
  kvkkEmail: "kvkk@pinkhometr.com.tr",
  address: "Sakarya Mah. 3011 Sk. No: 86 Çeşme / İzmir",
};

async function fillSellerPlaceholders() {
  const pages = await prisma.cmsPage.findMany({ select: { slug: true, content: true } });
  const today = new Date();
  const todayTr = `${String(today.getDate()).padStart(2, "0")}.${String(
    today.getMonth() + 1,
  ).padStart(2, "0")}.${today.getFullYear()}`;
  let changed = 0;

  for (const page of pages) {
    let content = page.content;
    for (const [placeholder, value] of Object.entries(SELLER_PLACEHOLDERS)) {
      content = content.split(placeholder).join(value);
    }
    // Yalnızca "Son güncelleme: [Tarih]" alanı; sözleşme gövdesindeki alıcı
    // tarihi sipariş anında doldurulur.
    content = content.replace(
      /(Son güncelleme(?: tarihi)?:<\/strong>\s*)\[Tarih\]/g,
      `$1${todayTr}`,
    );
    if (content !== page.content) {
      await prisma.cmsPage.update({ where: { slug: page.slug }, data: { content } });
      changed += 1;
    }
  }

  console.log(`✔ Satıcı yer tutucuları doldurulan sayfa: ${changed}`);
}

async function fillImprintSettings() {
  let filled = 0;

  for (const [key, value] of Object.entries(IMPRINT_DEFAULTS)) {
    const existing = await prisma.siteSetting.findUnique({ where: { key } });
    const isEmpty =
      !existing || existing.value.trim() === "" || existing.value.trim() === "-";
    if (!isEmpty) continue;

    await prisma.siteSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
    filled += 1;
    console.log(`  · ${key} dolduruldu`);
  }

  console.log(`✔ Künye ayarları dolduruldu: ${filled}`);
}

function isPlaceholder(content: string): boolean {
  const lower = content.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

async function seedLegalPages() {
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const page of LEGAL_PAGES) {
    const existing = await prisma.cmsPage.findUnique({ where: { slug: page.slug } });

    if (!existing) {
      await prisma.cmsPage.create({
        data: {
          title: page.title,
          slug: page.slug,
          type: page.type,
          content: page.content,
          seoDescription: page.seoDescription ?? null,
        },
      });
      created += 1;
      continue;
    }

    const shouldUpdate = FORCE || isPlaceholder(existing.content);
    if (!shouldUpdate) {
      skipped += 1;
      continue;
    }

    await prisma.cmsPage.update({
      where: { slug: page.slug },
      data: {
        title: page.title,
        type: page.type,
        content: page.content,
        seoDescription: existing.seoDescription ?? page.seoDescription ?? null,
      },
    });
    updated += 1;
  }

  console.log(
    `✔ Yasal sayfalar — oluşturulan: ${created}, güncellenen: ${updated}, korunan (özel içerik): ${skipped}`,
  );
}

async function ensureFooterLinks() {
  const group = await prisma.footerLinkGroup.findFirst({
    where: { title: { equals: "Yasal", mode: "insensitive" } },
    include: { links: true },
  });

  if (!group) {
    console.log("! \"Yasal\" footer grubu bulunamadı — atlandı.");
    return;
  }

  const existingUrls = new Set(group.links.map((link) => link.url));
  const missing = LEGAL_FOOTER_LINKS.filter((link) => !existingUrls.has(link.url));

  if (missing.length === 0) {
    console.log("✔ Yasal footer linkleri zaten tam.");
    return;
  }

  const startOrder =
    group.links.reduce((max, link) => Math.max(max, link.sortOrder), -1) + 1;

  await prisma.footerLink.createMany({
    data: missing.map((link, index) => ({
      groupId: group.id,
      label: link.label,
      url: link.url,
      sortOrder: startOrder + index,
    })),
  });

  console.log(`✔ Eksik yasal footer linkleri eklendi: ${missing.length}`);
}

async function rebrandSettings() {
  const settings = await prisma.siteSetting.findMany();
  let changed = 0;

  for (const setting of settings) {
    let value = setting.value;
    if (value.includes("Zoyo")) {
      value = value
        .replace(/Zoyo Mobilya/g, "Pink Home")
        .replace(/Zoyo/g, "Pink Home");
    }
    if (setting.key === "orderPrefix" && (value === "" || value === "ZY")) {
      value = "PH";
    }
    if (value !== setting.value) {
      await prisma.siteSetting.update({ where: { key: setting.key }, data: { value } });
      changed += 1;
      console.log(`  · ${setting.key}: ${setting.value} → ${value}`);
    }
  }

  console.log(`✔ Marka değerleri güncellendi: ${changed}`);
}

async function main() {
  await seedLegalPages();
  await fillSellerPlaceholders();
  await fillImprintSettings();
  await ensureFooterLinks();
  await rebrandSettings();
  console.log("\nTamamlandı.");
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
