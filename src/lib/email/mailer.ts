import "server-only";

/**
 * Sipariş e-postaları Mailflare (self-hosted webmail) gönderim API'si üzerinden
 * yollanır. Mailflare giden postayı kendi Resend anahtarıyla teslim eder ve
 * gönderilen kopyayı "Gönderilenler" kutusuna kaydeder.
 */
const DEFAULT_BASE_URL = "http://127.0.0.1:3900";

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export function isMailEnabled(): boolean {
  return (
    process.env.MAIL_ENABLED !== "false" &&
    Boolean(process.env.MAILFLARE_API_KEY) &&
    Boolean(process.env.MAILFLARE_MAILBOX_ID)
  );
}

/** Tek e-posta gönderir ve sağlayıcının mesaj kimliğini döndürür. */
export async function sendMail(input: SendMailInput): Promise<string> {
  const apiKey = process.env.MAILFLARE_API_KEY?.trim();
  const mailboxId = process.env.MAILFLARE_MAILBOX_ID?.trim();
  if (!apiKey) throw new Error("MAILFLARE_API_KEY tanımlı değil");
  if (!mailboxId) throw new Error("MAILFLARE_MAILBOX_ID tanımlı değil");

  const baseUrl = (
    process.env.MAILFLARE_API_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const from = process.env.MAIL_FROM?.trim() || "Pink Home <info@pinkhometr.com.tr>";

  const response = await fetch(`${baseUrl}/api/v1/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      mailboxId,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const payload = (await response.json().catch(() => null)) as
    | { messageId?: string; error?: string }
    | null;

  if (!response.ok) {
    throw new Error(
      `Mailflare ${response.status}: ${payload?.error ?? "gönderim başarısız"}`,
    );
  }

  return payload?.messageId ?? "";
}
