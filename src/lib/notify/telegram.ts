import "server-only";

const TELEGRAM_API = "https://api.telegram.org";

export function isTelegramEnabled(): boolean {
  return (
    process.env.TELEGRAM_ENABLED !== "false" &&
    Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()) &&
    Boolean(process.env.TELEGRAM_CHAT_ID?.trim())
  );
}

/**
 * Telegram Bot API üzerinden HTML biçimli tek mesaj gönderir.
 * Token/chat id yoksa çağrılmamalıdır (bkz. isTelegramEnabled).
 */
export async function sendTelegramMessage(html: string): Promise<number> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN tanımlı değil");
  if (!chatId) throw new Error("TELEGRAM_CHAT_ID tanımlı değil");

  const response = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await response
    .json()
    .catch(() => null)) as
    | { ok?: boolean; description?: string; result?: { message_id?: number } }
    | null;

  if (!response.ok || !payload?.ok) {
    throw new Error(
      `Telegram ${response.status}: ${payload?.description ?? "gönderim başarısız"}`,
    );
  }

  return payload.result?.message_id ?? 0;
}
