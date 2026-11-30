import type { BankAccount, Order, OrderItem } from "@/generated/prisma/client";
import type { SiteSettings } from "@/lib/settings";

import {
  escapeHtml,
  formatTRY,
  renderInfoBox,
  renderLayout,
  renderParagraph,
} from "./render";

export type OrderEmailType =
  | "ORDER_RECEIVED"
  | "PAYMENT_PENDING"
  | "PAID"
  | "SHIPPED"
  | "COMPLETED"
  | "CANCELLED";

type OrderWithItems = Order & { items: OrderItem[] };

type BuildInput = {
  type: OrderEmailType;
  order: OrderWithItems;
  settings: SiteSettings;
  bankAccounts: BankAccount[];
  /** Adminin "tekrar mail gönder" sırasında eklediği, müşteriye görünen not. */
  customNote?: string | null;
};

export type OrderEmailContent = {
  subject: string;
  html: string;
  text: string;
};

const SUBJECTS: Record<OrderEmailType, (orderNumber: string) => string> = {
  ORDER_RECEIVED: (number) => `Siparişiniz alındı · ${number}`,
  PAYMENT_PENDING: (number) => `Ödeme bilgileri · ${number}`,
  PAID: (number) => `Ödemeniz alındı · ${number}`,
  SHIPPED: (number) => `Siparişiniz kargoda · ${number}`,
  COMPLETED: (number) => `Teslimat tamamlandı · ${number}`,
  CANCELLED: (number) => `Siparişiniz iptal edildi · ${number}`,
};

const TITLES: Record<OrderEmailType, string> = {
  ORDER_RECEIVED: "Siparişiniz alındı",
  PAYMENT_PENDING: "Ödeme bilgileri",
  PAID: "Ödemeniz alındı",
  SHIPPED: "Siparişiniz kargoda",
  COMPLETED: "Teslimat tamamlandı",
  CANCELLED: "Siparişiniz iptal edildi",
};

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ||
    "https://www.pinkhometr.com.tr"
  );
}

/**
 * Sipariş özeti bağlantısı. Durum sayfası sipariş numarasının yanı sıra
 * tahmin edilemez `accessToken` ile yetkilendirilir.
 */
function orderSummaryPath(order: OrderWithItems): string {
  return `/siparis/basarili?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(order.accessToken)}`;
}

function addressLine(order: OrderWithItems): string {
  const postal = order.postalCode ? ` ${order.postalCode}` : "";
  return `${order.address}, ${order.district}/${order.city}${postal}`;
}

function summaryHtml(order: OrderWithItems): string {
  const rows = order.items
    .map(
      (item) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #e7e5e4;font-size:13px;line-height:1.5;">
          ${escapeHtml(item.productName)}
          <div style="color:#78716c;font-size:11px;">${escapeHtml(item.productCode)}</div>
        </td>
        <td style="padding:8px 4px;border-bottom:1px solid #e7e5e4;font-size:13px;text-align:center;">${item.quantity}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e7e5e4;font-size:13px;text-align:right;white-space:nowrap;">${formatTRY(item.unitPrice.toString())}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e7e5e4;font-size:13px;text-align:right;white-space:nowrap;">${formatTRY(item.totalPrice.toString())}</td>
      </tr>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-collapse:collapse;">
    <thead>
      <tr>
        <th align="left" style="padding:0 0 6px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#78716c;">Ürün</th>
        <th align="center" style="padding:0 4px 6px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#78716c;">Adet</th>
        <th align="right" style="padding:0 0 6px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#78716c;">Birim</th>
        <th align="right" style="padding:0 0 6px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#78716c;">Toplam</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td style="padding:4px 0;font-size:13px;color:#57534e;">Ara toplam</td>
      <td align="right" style="padding:4px 0;font-size:13px;">${formatTRY(order.subtotal.toString())}</td>
    </tr>
    <tr>
      <td style="padding:8px 0 0;font-size:15px;font-weight:600;">Toplam</td>
      <td align="right" style="padding:8px 0 0;font-size:15px;font-weight:600;">${formatTRY(order.total.toString())}</td>
    </tr>
  </table>`;
}

function summaryText(order: OrderWithItems): string {
  const items = order.items
    .map(
      (item) =>
        `- ${item.productName} (${item.productCode}) x ${item.quantity} — ${formatTRY(item.totalPrice.toString())}`,
    )
    .join("\n");
  return `${items}\n\nAra toplam: ${formatTRY(order.subtotal.toString())}\nToplam: ${formatTRY(order.total.toString())}`;
}

function paymentHtml(order: OrderWithItems, banks: BankAccount[]): string {
  const accounts = banks
    .map(
      (bank) => `<div style="margin:0 0 10px;">
        <strong>${escapeHtml(bank.bankName)}</strong><br />
        Hesap sahibi: ${escapeHtml(bank.accountHolder)}<br />
        IBAN: <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(bank.iban)}</span>
        ${bank.description ? `<br />${escapeHtml(bank.description)}` : ""}
      </div>`,
    )
    .join("");

  return renderInfoBox(
    `<div style="margin:0 0 8px;font-weight:600;">Ödeme tutarı: ${formatTRY(order.total.toString())}</div>
     ${accounts}
     <div style="color:#57534e;">Açıklama alanına <strong>${escapeHtml(order.orderNumber)}</strong> yazmanız yeterli.</div>`,
  );
}

function paymentText(order: OrderWithItems, banks: BankAccount[]): string {
  const accounts = banks
    .map(
      (bank) =>
        `${bank.bankName}\nHesap sahibi: ${bank.accountHolder}\nIBAN: ${bank.iban}${bank.description ? `\n${bank.description}` : ""}`,
    )
    .join("\n\n");
  return `Ödeme tutarı: ${formatTRY(order.total.toString())}\n\n${accounts}\n\nAçıklama alanına ${order.orderNumber} yazmanız yeterli.`;
}

function intro(type: OrderEmailType): string {
  switch (type) {
    case "ORDER_RECEIVED":
      return "Siparişiniz bize ulaştı. Ekibimiz siparişinizi inceleyip ödeme ve teslimat süreciyle ilgili sizinle iletişime geçecek.";
    case "PAYMENT_PENDING":
      return "Siparişiniz onaylandı. Aşağıdaki hesaba ödeme yapabilirsiniz.";
    case "PAID":
      return "Ödemeniz alındı. Siparişiniz üretim planına alındı.";
    case "SHIPPED":
      return "Siparişiniz yola çıktı.";
    case "COMPLETED":
      return "Siparişiniz teslim edildi. Bizi tercih ettiğiniz için teşekkür ederiz.";
    case "CANCELLED":
      return "Siparişiniz iptal edildi.";
  }
}

export function buildOrderEmail({
  type,
  order,
  settings,
  bankAccounts,
  customNote,
}: BuildInput): OrderEmailContent {
  const siteName = settings.siteName || "Pink Home";
  const title = TITLES[type];
  const customer = order.customerFirstName || "Değerli müşterimiz";

  const bodyParts: string[] = [
    renderParagraph(`Merhaba ${escapeHtml(customer)},`),
    renderParagraph(escapeHtml(intro(type))),
    renderInfoBox(
      `<div><strong>Sipariş numarası:</strong> ${escapeHtml(order.orderNumber)}</div>
       <div style="margin-top:4px;"><strong>Teslimat adresi:</strong> ${escapeHtml(addressLine(order))}</div>`,
    ),
  ];

  if (customNote) {
    bodyParts.push(
      renderInfoBox(
        `<div style="color:#78716c;font-size:12px;margin-bottom:4px;">Siparişinizle ilgili not</div>${escapeHtml(customNote)}`,
      ),
    );
  }

  if (type === "PAYMENT_PENDING") {
    if (bankAccounts.length > 0) bodyParts.push(paymentHtml(order, bankAccounts));
    bodyParts.push(
      renderParagraph(
        `<span style="color:#57534e;font-size:13px;">Kargo/teslimat bedeli ayrıca bildirilecektir.</span>`,
      ),
    );
  }

  if (type === "ORDER_RECEIVED" && order.customerNote) {
    bodyParts.push(
      renderInfoBox(
        `<div style="color:#78716c;font-size:12px;margin-bottom:4px;">Sipariş notunuz</div>${escapeHtml(order.customerNote)}`,
      ),
    );
  }

  if (type === "SHIPPED" && order.productionNote) {
    // Bu alan müşteriye görünür: iç not yerine kargo takip bilgisi yazılmalı.
    bodyParts.push(
      renderInfoBox(`<strong>Kargo/teslimat bilgisi:</strong> ${escapeHtml(order.productionNote)}`),
    );
  }

  if (type === "CANCELLED" && order.adminNote) {
    bodyParts.push(
      renderInfoBox(`<strong>İptal nedeni:</strong> ${escapeHtml(order.adminNote)}`),
    );
  }

  if (type === "CANCELLED" && order.status === "CANCELLED") {
    bodyParts.push(
      renderParagraph(
        `Ödeme yaptıysanız iade süreci için ${escapeHtml(settings.email || "bizimle")} adresinden bize ulaşabilirsiniz.`,
      ),
    );
  }

  if (type === "COMPLETED") {
    bodyParts.push(
      renderParagraph(
        `Sorunuz olursa ${escapeHtml(settings.email || "bizimle")} adresinden veya ${escapeHtml(settings.phone || "telefonla")} bize ulaşabilirsiniz.`,
      ),
    );
  }

  bodyParts.push(summaryHtml(order));

  bodyParts.push(
    renderParagraph(
      `<a href="${escapeHtml(`${siteUrl()}${orderSummaryPath(order)}`)}" style="color:#1c1917;text-decoration:underline;">Sipariş özetini görüntüle</a>`,
    ),
  );

  const html = renderLayout({
    siteName,
    title,
    bodyHtml: bodyParts.join("\n"),
    footer: {
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
    },
  });

  const textParts = [
    `Merhaba ${customer},`,
    "",
    intro(type),
    "",
    `Sipariş numarası: ${order.orderNumber}`,
    `Teslimat adresi: ${addressLine(order)}`,
  ];

  if (type === "PAYMENT_PENDING" && bankAccounts.length > 0) {
    textParts.push("", paymentText(order, bankAccounts));
  }
  if (customNote) {
    textParts.push("", `Siparişinizle ilgili not: ${customNote}`);
  }
  if (type === "PAYMENT_PENDING") {
    textParts.push("", "Kargo/teslimat bedeli ayrıca bildirilecektir.");
  }
  if (type === "ORDER_RECEIVED" && order.customerNote) {
    textParts.push("", `Sipariş notunuz: ${order.customerNote}`);
  }
  if (type === "SHIPPED" && order.productionNote) {
    textParts.push("", `Kargo/teslimat bilgisi: ${order.productionNote}`);
  }
  if (type === "CANCELLED" && order.adminNote) {
    textParts.push("", `İptal nedeni: ${order.adminNote}`);
  }

  textParts.push(
    "",
    summaryText(order),
    "",
    `Sipariş özeti: ${siteUrl()}${orderSummaryPath(order)}`,
    "",
    `${siteName}${settings.address ? ` · ${settings.address}` : ""}${settings.phone ? ` · Tel: ${settings.phone}` : ""}${settings.email ? ` · ${settings.email}` : ""}`,
    "Bu e-posta siparişinizle ilgili işlemsel bir bilgilendirmedir.",
  );

  return {
    subject: SUBJECTS[type](order.orderNumber),
    html,
    text: textParts.join("\n"),
  };
}
