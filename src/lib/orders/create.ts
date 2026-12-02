import "server-only";

import { randomBytes } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";

import { getActiveLegalSnapshot } from "@/lib/legal";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/settings";
import type { CheckoutInput } from "@/validations/order";

type PrismaDecimal = { toString(): string };

function effectiveUnitPrice(product: {
  price: PrismaDecimal;
  discountPrice: PrismaDecimal | null;
}): number {
  const discount = product.discountPrice ? Number(product.discountPrice) : null;
  const base = Number(product.price);
  return discount !== null && discount > 0 && discount < base ? discount : base;
}

export type CreateOrderContext = {
  ip: string | null;
  userAgent: string | null;
  // Giriş yapmış üyenin kimliği (oturumdan okunur). Misafir siparişte null.
  // İstemciden asla alınmaz; API route'u oturumu kendisi doğrular.
  customerId?: string | null;
};

export type CreatedOrder = {
  id: string;
  orderNumber: string;
  accessToken: string;
  total: Prisma.Decimal;
};

/** Sipariş durumu sayfaları için 128 bit tahmin edilemez erişim anahtarı. */
export function generateOrderAccessToken(): string {
  return randomBytes(16).toString("hex");
}

export type CreateOrderResult =
  | { ok: true; order: CreatedOrder }
  | { ok: false; status: 409; error: string };

/**
 * Sepetten sipariş oluşturur. Tutar daima veritabanındaki ürün fiyatlarından
 * hesaplanır — istemciden gelen tutara asla güvenilmez.
 *
 * Yasal onaylar (acceptedTerms / acceptedLegal) ve onay audit bilgisi
 * (consentIp / consentUserAgent) siparişle birlikte tek transaction'da yazılır.
 */
export async function createOrderFromCart(
  input: CheckoutInput,
  context: CreateOrderContext,
): Promise<CreateOrderResult> {
  // Aynı üründen birden fazla satır birleştirilir
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    quantities.set(
      item.productId,
      Math.min(99, (quantities.get(item.productId) ?? 0) + item.quantity),
    );
  }

  const settings = await getSiteSettings();
  const prefix = settings.orderPrefix || "PH";
  const year = new Date().getFullYear();

  return prisma.$transaction(async (tx) => {
    // Yasal metin versiyonları sipariş yazımıyla aynı transaction içinde okunur.
    let legalSnapshot: Awaited<ReturnType<typeof getActiveLegalSnapshot>> = [];
    try {
      legalSnapshot = await getActiveLegalSnapshot();
    } catch {
      legalSnapshot = [];
    }

    const products = await tx.product.findMany({
      where: { id: { in: [...quantities.keys()] }, status: "ACTIVE" },
    });

    if (products.length !== quantities.size) {
      return {
        ok: false as const,
        status: 409 as const,
        error:
          "Sepetinizdeki bazı ürünler artık mevcut değil. Lütfen sepetinizi güncelleyin.",
      };
    }

    let subtotal = 0;
    for (const product of products) {
      subtotal += effectiveUnitPrice(product) * quantities.get(product.id)!;
    }
    subtotal = Number(subtotal.toFixed(2));

    // Atomik sipariş numarası üretimi
    const sequence = await tx.orderSequence.upsert({
      where: { year },
      update: { lastNo: { increment: 1 } },
      create: { year, lastNo: 1 },
    });
    const orderNumber = `${prefix}-${year}-${String(sequence.lastNo).padStart(6, "0")}`;

    const created = await tx.order.create({
      data: {
        orderNumber,
        accessToken: generateOrderAccessToken(),
        customerId: context.customerId ?? null,
        customerFirstName: input.customerFirstName,
        customerLastName: input.customerLastName,
        phone: input.phone.raw,
        phoneNormalized: input.phone.normalized,
        email: input.email || null,
        city: input.city,
        district: input.district,
        address: input.address,
        postalCode: input.postalCode || null,
        invoiceType: input.invoiceType,
        tcNumber:
          input.invoiceType === "INDIVIDUAL" && input.tcNumber ? input.tcNumber : null,
        companyName: input.invoiceType === "CORPORATE" ? input.companyName || null : null,
        taxOffice: input.invoiceType === "CORPORATE" ? input.taxOffice || null : null,
        taxNumber: input.invoiceType === "CORPORATE" ? input.taxNumber || null : null,
        invoiceAddress: input.invoiceAddress || null,
        subtotal: subtotal.toFixed(2),
        total: subtotal.toFixed(2),
        status: "PENDING",
        customerNote: input.note || null,
        marketingConsent: input.acceptMarketing === true,
        acceptedTerms: {
          preliminaryInfo: true,
          kvkk: true,
          privacy: true,
          distanceSales: true,
          acceptedAt: new Date().toISOString(),
        },
        consentIp: context.ip,
        consentUserAgent: context.userAgent,
        acceptedLegal:
          legalSnapshot.length > 0
            ? (legalSnapshot as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        items: {
          create: products.map((product) => {
            const quantity = quantities.get(product.id)!;
            const unitPrice = effectiveUnitPrice(product);
            return {
              productId: product.id,
              productName: product.name,
              productCode: product.productCode,
              quantity,
              unitPrice: unitPrice.toFixed(2),
              totalPrice: (unitPrice * quantity).toFixed(2),
            };
          }),
        },
      },
      select: { id: true, orderNumber: true, accessToken: true, total: true },
    });

    return { ok: true as const, order: created };
  });
}
