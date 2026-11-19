import "server-only";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export type SendMailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

export function isMailEnabled(): boolean {
  return process.env.MAIL_ENABLED !== "false" && Boolean(process.env.RESEND_API_KEY);
}

/**
 * Resend HTTP API üzerinden tek e-posta gönderir.
 * Anahtar yoksa veya MAIL_ENABLED=false ise çağrılmamalıdır (bkz. isMailEnabled).
 */
export async function sendMail(input: SendMailInput): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("RESEND_API_KEY tanımlı değil");

  const from = process.env.MAIL_FROM?.trim() || "Pink Home <noreply@pinkhometr.com.tr>";
  const replyTo = (input.replyTo ?? process.env.MAIL_REPLY_TO)?.trim();

  const response = await fetch(RESEND_EMAILS_URL, {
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
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await response.json().catch(() => null)) as
    | { id?: string; message?: string }
    | null;

  if (!response.ok) {
    throw new Error(
      `Resend ${response.status}: ${payload?.message ?? "gönderim başarısız"}`,
    );
  }

  return payload?.id ?? "";
}
