-- Yasal onayın alındığı IP ve tarayıcı bilgisini saklamak için (KVKK ispat yükü).
ALTER TABLE "orders"
  ADD COLUMN "consentIp" TEXT,
  ADD COLUMN "consentUserAgent" TEXT;
