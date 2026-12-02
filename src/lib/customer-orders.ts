import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Giriş yapmış üyenin siparişleri. Yetkilendirme yalnızca sunucu tarafındaki
 * oturum kimliğine dayanır; istemciden gelen hiçbir parametre kullanılmaz.
 */
export async function getCustomerOrders(customerId: string) {
  return prisma.order.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      total: true,
      createdAt: true,
      paidAt: true,
      items: {
        select: {
          id: true,
          productName: true,
          productCode: true,
          quantity: true,
          totalPrice: true,
        },
      },
    },
  });
}

/** Üyenin tek bir siparişi; başka müşterinin siparişi asla dönmez. */
export async function getCustomerOrder(customerId: string, orderNumber: string) {
  return prisma.order.findFirst({
    where: { customerId, orderNumber },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      subtotal: true,
      total: true,
      createdAt: true,
      paidAt: true,
      productionStage: true,
      productionNote: true,
      customerNote: true,
      customerFirstName: true,
      customerLastName: true,
      phone: true,
      email: true,
      city: true,
      district: true,
      address: true,
      postalCode: true,
      invoiceType: true,
      companyName: true,
      taxOffice: true,
      taxNumber: true,
      invoiceAddress: true,
      items: {
        select: {
          id: true,
          productName: true,
          productCode: true,
          quantity: true,
          unitPrice: true,
          totalPrice: true,
        },
      },
      payments: {
        where: { status: "PAID" },
        orderBy: { paidAt: "desc" },
        take: 1,
        select: { installment: true, authCode: true },
      },
    },
  });
}

export type CustomerOrderListItem = Awaited<ReturnType<typeof getCustomerOrders>>[number];
export type CustomerOrderDetail = NonNullable<Awaited<ReturnType<typeof getCustomerOrder>>>;
