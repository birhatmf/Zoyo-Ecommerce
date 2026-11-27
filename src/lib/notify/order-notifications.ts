import "server-only";

import type { Order, OrderItem } from "@/generated/prisma/client";
import { escapeHtml, formatTRY } from "@/lib/email/render";
import { prisma } from "@/lib/prisma";
import { getSiteSettings, type SiteSettings } from "@/lib/settings";

import { isTelegramEnabled, sendTelegramMessage } from "./telegram";

/** Telegram limiti 4096 karakter; güvenli pay bırakıyoruz. */
const TEXT_LIMIT = 4000;
const MAX_PRODUCT_NAME = 80;

type OrderWithItems = Order & { items: OrderItem[] };

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
    "https://www.pinkhometr.com.tr"
  );
}

/** Saf fonksiyon: siparişten Telegram mesajı üretir (test edilebilir). */
export function buildNewOrderTelegramMessage(
  order: OrderWithItems,
  settings: SiteSettings,
): string {
  const siteName = settings.siteName || "Pink Home";
  const customer = `${order.customerFirstName} ${order.customerLastName}`.trim();

  const header = [
    `🛒 <b>Yeni sipariş</b> · <code>${escapeHtml(order.orderNumber)}</code>`,
    "",
    `👤 ${escapeHtml(customer)}`,
    `📞 ${escapeHtml(order.phone)}`,
    `📍 ${escapeHtml(order.district)} / ${escapeHtml(order.city)}`,
    `💰 <b>${formatTRY(order.total.toString())}</b>`,
  ].join("\n");

  const note = order.customerNote
    ? `\n\n📝 <b>Not:</b> ${escapeHtml(order.customerNote.slice(0, 300))}`
    : "";

  const adminUrl = `${siteUrl()}/admin/orders/${order.id}`;
  const link = `\n\n<a href="${escapeHtml(adminUrl)}">${escapeHtml(siteName)} panelinde görüntüle</a>`;

  const itemsHeader = `\n\n📦 <b>Ürünler (${order.items.length})</b>`;
  const itemLines = order.items.map(
    (item) =>
      `• ${escapeHtml(item.productName.slice(0, MAX_PRODUCT_NAME))} ×${item.quantity} — ${formatTRY(item.totalPrice.toString())}`,
  );

  const fixedLength = header.length + itemsHeader.length + note.length + link.length;
  let visibleCount = itemLines.length;
  const hiddenText = () => (visibleCount < itemLines.length ? `\n• … +${itemLines.length - visibleCount} ürün daha` : "");

  while (
    visibleCount > 0 &&
    fixedLength + itemLines.slice(0, visibleCount).join("\n").length + hiddenText().length + 20 > TEXT_LIMIT
  ) {
    visibleCount -= 1;
  }

  const visible = itemLines.slice(0, visibleCount).join("\n");

  return `${header}${itemsHeader}${visible ? `\n${visible}` : ""}${hiddenText()}${note}${link}`;
}

/** Sipariş oluşturulduktan sonra çağrılır. Hata siparişi etkilemez. */
export async function notifyNewOrderTelegram(orderId: string): Promise<void> {
  if (!isTelegramEnabled()) return;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return;

    const settings = await getSiteSettings();
    await sendTelegramMessage(buildNewOrderTelegramMessage(order, settings));
  } catch (error) {
    console.error(
      `[telegram] yeni sipariş bildirimi gönderilemedi (${orderId})`,
      error,
    );
  }
}
