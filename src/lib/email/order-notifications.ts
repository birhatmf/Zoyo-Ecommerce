import "server-only";

import type { OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getSiteSettings } from "@/lib/settings";

import { buildOrderEmail, type OrderEmailType } from "./order-templates";
import { isMailEnabled, sendMail } from "./mailer";

/** Hangi sipariş durumu müşteriye e-posta gönderir. null = gönderilmez. */
const STATUS_EMAIL: Record<OrderStatus, OrderEmailType | null> = {
  PENDING: "ORDER_RECEIVED",
  APPROVED: null,
  PAYMENT_PENDING: "PAYMENT_PENDING",
  PAID: "PAID",
  IN_PRODUCTION: null, // karar: gönderilmiyor
  READY: null, // SHIPPED ile birleşir
  SHIPPED: "SHIPPED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

/** Sipariş oluşturulduktan sonra çağrılır (ORDER_RECEIVED). */
export async function notifyOrderCreated(orderId: string): Promise<void> {
  await deliver(orderId, "ORDER_RECEIVED");
}

/**
 * Admin durum değişikliğinden sonra çağrılır. Yalnızca müşteriye anlamlı
 * durumlarda mail gönderir; aynı sipariş+tip bir kez gönderilir.
 */
export async function notifyOrderStatusChanged(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  const type = STATUS_EMAIL[status];
  if (!type) return;
  await deliver(orderId, type);
}

export type DeliverResult =
  | { ok: true }
  | { ok: false; error: string };

type DeliverOptions = {
  /** Müşteriye gösterilecek ek not (manuel gönderimde). */
  customNote?: string | null;
  /** true ise idempotency kaydı yok sayılır (tekrar gönderim). */
  force?: boolean;
  /** false ise OrderEmail kaydı yazılmaz (manuel gönderimde). */
  persist?: boolean;
};

async function deliver(
  orderId: string,
  type: OrderEmailType,
  options: DeliverOptions = {},
): Promise<DeliverResult> {
  const { customNote = null, force = false, persist = true } = options;

  if (!isMailEnabled()) {
    return {
      ok: false,
      error:
        "E-posta gönderimi kapalı (MAIL_ENABLED, MAILFLARE_API_KEY veya MAILFLARE_MAILBOX_ID).",
    };
  }

  try {
    if (!force) {
      const existing = await prisma.orderEmail.findUnique({
        where: { orderId_type: { orderId, type } },
        select: { status: true },
      });
      if (existing?.status === "SENT") return { ok: true };
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return { ok: false, error: "Sipariş bulunamadı." };

    if (!order.email) {
      if (persist) {
        await record(orderId, type, "SKIPPED", {
          error: "Müşteri e-posta adresi yok",
        });
      }
      return { ok: false, error: "Müşterinin e-posta adresi kayıtlı değil." };
    }

    const bankAccounts =
      type === "PAYMENT_PENDING"
        ? await prisma.bankAccount.findMany({
            where: { active: true },
            orderBy: [{ sortOrder: "asc" }, { bankName: "asc" }],
          })
        : [];

    if (type === "PAYMENT_PENDING" && bankAccounts.length === 0) {
      if (persist) {
        await record(orderId, type, "SKIPPED", {
          error: "Aktif banka hesabı yok",
        });
      }
      return { ok: false, error: "Aktif banka hesabı yok." };
    }

    const settings = await getSiteSettings();
    const content = buildOrderEmail({
      type,
      order,
      settings,
      bankAccounts,
      customNote,
    });

    const providerId = await sendMail({
      to: order.email,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });

    if (persist) {
      await record(orderId, type, "SENT", {
        providerId: providerId || null,
        sentAt: new Date(),
      });
    }

    return { ok: true };
  } catch (error) {
    console.error(`[order-email] ${type} gönderilemedi (${orderId})`, error);
    const message =
      error instanceof Error ? error.message.slice(0, 500) : "Bilinmeyen hata";
    if (persist) {
      await record(orderId, type, "FAILED", { error: message }).catch(
        () => undefined,
      );
    }
    return { ok: false, error: message };
  }
}

/** Admin panelinden elle/tekrar e-posta gönderimi. */
export async function resendOrderEmail(
  orderId: string,
  type: OrderEmailType,
  customNote?: string | null,
): Promise<DeliverResult> {
  return deliver(orderId, type, { customNote, force: true, persist: false });
}

async function record(
  orderId: string,
  type: OrderEmailType,
  status: "SENT" | "FAILED" | "SKIPPED",
  data: { providerId?: string | null; error?: string | null; sentAt?: Date | null },
): Promise<void> {
  const fields = {
    status,
    providerId: data.providerId ?? null,
    error: data.error ?? null,
    sentAt: data.sentAt ?? null,
  };

  await prisma.orderEmail.upsert({
    where: { orderId_type: { orderId, type } },
    create: {
      orderId,
      type,
      ...fields,
      attempts: status === "FAILED" ? 1 : 0,
    },
    update: {
      ...fields,
      ...(status === "FAILED" ? { attempts: { increment: 1 } } : {}),
    },
  });
}
