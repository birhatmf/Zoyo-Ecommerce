-- CreateTable
CREATE TABLE "order_emails" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "order_emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_emails_orderId_idx" ON "order_emails"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "order_emails_orderId_type_key" ON "order_emails"("orderId", "type");

-- AddForeignKey
ALTER TABLE "order_emails" ADD CONSTRAINT "order_emails_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
