export function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

export function formatTRY(value: string | number): string {
  const amount = Number(value);
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: "TRY",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${safe.toFixed(2)} TL`;
  }
}

export type MailLayoutInput = {
  siteName: string;
  title: string;
  bodyHtml: string;
  footer: {
    address?: string;
    phone?: string;
    email?: string;
  };
};

/** Sade, satır içi stilli, görsel barındırmayan e-posta iskeleti. */
export function renderLayout({
  siteName,
  title,
  bodyHtml,
  footer,
}: MailLayoutInput): string {
  const footerLines = [
    footer.address ? escapeHtml(footer.address) : "",
    footer.phone ? `Tel: ${escapeHtml(footer.phone)}` : "",
    footer.email ? escapeHtml(footer.email) : "",
  ].filter(Boolean);

  return `<!doctype html>
<html lang="tr">
<body style="margin:0;padding:0;background:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
  <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
    <div style="background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;overflow:hidden;">
      <div style="padding:20px 24px;border-bottom:1px solid #e7e5e4;">
        <span style="font-size:16px;font-weight:600;letter-spacing:.01em;">${escapeHtml(siteName)}</span>
      </div>
      <div style="padding:24px;">
        <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;">${escapeHtml(title)}</h1>
        ${bodyHtml}
      </div>
    </div>
    <div style="padding:16px 8px;font-size:12px;line-height:1.6;color:#78716c;text-align:center;">
      ${footerLines.join(" · ")}
      <div style="margin-top:8px;">Bu e-posta siparişinizle ilgili işlemsel bir bilgilendirmedir.</div>
    </div>
  </div>
</body>
</html>`;
}

export function renderButton(href: string, label: string): string {
  return `<p style="margin:20px 0 0;">
    <a href="${escapeHtml(href)}" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#1c1917;color:#ffffff;text-decoration:none;font-size:14px;">${escapeHtml(label)}</a>
  </p>`;
}

export function renderParagraph(text: string): string {
  return `<p style="margin:0 0 12px;font-size:14px;line-height:1.65;">${text}</p>`;
}

export function renderInfoBox(html: string): string {
  return `<div style="margin:16px 0;padding:14px 16px;background:#fafaf9;border:1px solid #e7e5e4;border-radius:8px;font-size:14px;line-height:1.65;">${html}</div>`;
}
