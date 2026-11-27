import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { requireRoleForApi } from "@/lib/auth";
import { cancelOrRefundPayment } from "@/lib/nkolay/client";
import { isNkolayConfigured } from "@/lib/nkolay/config";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  orderNumber: z.string().trim().min(3).max(64),
  type: z.enum(["cancel", "refund"]).default("refund"),
  /** Boş bırakılırsa ödemenin tamamı iade edilir. */
  amount: z.string().trim().optional(),
});

/**
 * Nkolay iptal / iade. Yalnızca ADMIN rolüne açıktır. Kart bilgisi içermez;
 * bankaya yalnızca referans ve tutar gönderilir.
 */
export async function POST(request: NextRequest) {
  const admin = await requireRoleForApi("ADMIN");
  if (!admin) {
    return NextResponse.json({ error: "Bu işlem için yetkiniz yok." }, { status: 401 });
  }

  if (!(await isNkolayConfigured())) {
    return NextResponse.json(
      { error: "Ödeme altyapısı yapılandırılmadı." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Geçersiz istek" }, { status: 400 });
  }

  const order = await prisma.order.findFirst({
    where: { orderNumber: parsed.data.orderNumber },
    select: {
      id: true,
      orderNumber: true,
      payments: {
        where: { status: "PAID" },
        orderBy: { paidAt: "desc" },
        take: 1,
        select: { id: true, referenceCode: true, amount: true, paidAt: true },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı" }, { status: 404 });
  }

  const payment = order.payments[0];
  if (!payment?.referenceCode) {
    return NextResponse.json(
      { error: "Bu sipariş için iade edilebilir ödeme bulunamadı." },
      { status: 409 },
    );
  }

  const trxDate = (payment.paidAt ?? new Date()).toISOString().slice(0, 10);
  const result = await cancelOrRefundPayment({
    referenceCode: payment.referenceCode,
    type: parsed.data.type,
    amount: parsed.data.amount || Number(payment.amount).toFixed(2),
    trxDate,
  });

  if (!result.ok) {
    console.error("Nkolay cancel/refund failed:", {
      orderNumber: order.orderNumber,
      status: result.status,
      error: result.error,
    });
    return NextResponse.json(
      { error: result.error || "Banka işlemi reddetti.", detail: result.data },
      { status: 502 },
    );
  }

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: parsed.data.type === "cancel" ? "CANCELLED" : "REFUNDED",
      refundedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true, data: result.data });
}
