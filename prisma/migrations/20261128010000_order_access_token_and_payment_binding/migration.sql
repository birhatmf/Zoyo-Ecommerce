-- Güvenlik sertleştirmesi (denetim bulguları 1-4).

-- 1) Sipariş durumu sayfaları ve tekrar ödeme ucu için tahmin edilemez
--    erişim anahtarı. Mevcut siparişler için geriye dönük üretilir.
ALTER TABLE "orders" ADD COLUMN "accessToken" TEXT;

UPDATE "orders"
SET "accessToken" = md5(random()::text || clock_timestamp()::text || "id"::text)
WHERE "accessToken" IS NULL;

ALTER TABLE "orders" ALTER COLUMN "accessToken" SET NOT NULL;

CREATE UNIQUE INDEX "orders_accessToken_key" ON "orders"("accessToken");

-- 2) Banka işlem referansı yalnızca tek bir ödeme kaydını onaylayabilir.
--    (Callback tekrarının başka bir siparişe uygulanmasını engeller.)
--    Eski kayıtlarda (başarısız denemeler referansı da yazıyordu) aynı referans
--    birden fazla satırda olabilir; tekil indeks öncesi tekilleştirilir.
--    Kazanan satır: PAID olan, yoksa en eski kayıt. Diğerlerinin referansı
--    NULL'lanır (geçmiş veri silinmez, yalnızca bağ kopar).
UPDATE "payments" AS p
SET "referenceCode" = NULL
WHERE p."referenceCode" IS NOT NULL
  AND p."id" <> (
    SELECT p2."id"
    FROM "payments" AS p2
    WHERE p2."referenceCode" = p."referenceCode"
    ORDER BY (p2."status" = 'PAID') DESC, p2."createdAt" ASC
    LIMIT 1
  );

CREATE UNIQUE INDEX "payments_referenceCode_key" ON "payments"("referenceCode");

-- 3) TOTP tekrar kullanım koruması ve oturum iptali.
ALTER TABLE "admin_users"
  ADD COLUMN "totpLastUsedStep" INTEGER,
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
