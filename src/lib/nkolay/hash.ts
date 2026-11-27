import { createHash, timingSafeEqual } from "node:crypto";

// Paynkolay hash algoritmaları.
// Kaynak: paynkolay.com.tr/entegrasyon/04-hash-request.php ve 05-hash-response.php

/** Europe/Istanbul saat diliminde `dd-MM-yyyy HH:mm:ss` (rnd alanı). */
export function formatTurkeyDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";

  return `${get("day")}-${get("month")}-${get("year")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

function sha512Base64(input: string): string {
  return createHash("sha512").update(input, "utf8").digest("base64");
}

export type RequestHashInput = {
  sx: string;
  clientRefCode: string;
  amount: string;
  successUrl: string;
  failUrl: string;
  rnd: string;
  customerKey?: string;
  secretKey: string;
};

/**
 * Ödeme formu için `hashDataV2`.
 * Sıra: sx|clientRefCode|amount|successUrl|failUrl|rnd|customerKey|merchantSecretKey
 * NOT: cardHolderIP hash'e DAHİL DEĞİLDİR (resmi PHP örneği ve hash test formu).
 */
export function buildRequestHash({
  sx,
  clientRefCode,
  amount,
  successUrl,
  failUrl,
  rnd,
  customerKey = "",
  secretKey,
}: RequestHashInput): string {
  return sha512Base64(
    [sx, clientRefCode, amount, successUrl, failUrl, rnd, customerKey, secretKey].join("|"),
  );
}

export type CallbackHashInput = {
  MERCHANT_NO: string;
  REFERENCE_CODE: string;
  AUTH_CODE: string;
  RESPONSE_CODE: string;
  USE_3D: string;
  RND: string;
  INSTALLMENT: string;
  AUTHORIZATION_AMOUNT: string;
  CURRENCY_CODE: string;
  secretKey: string;
};

/**
 * Bankadan dönen sonucun `hashDataV2` doğrulaması.
 * Sıra: MERCHANT_NO|REFERENCE_CODE|AUTH_CODE|RESPONSE_CODE|USE_3D|RND|INSTALLMENT|AUTHORIZATION_AMOUNT|CURRENCY_CODE|merchantSecretKey
 * Dikkat: buradaki RND, istekte gönderdiğimiz rnd'den farklıdır (banka üretir).
 */
export function buildCallbackHash({
  MERCHANT_NO,
  REFERENCE_CODE,
  AUTH_CODE,
  RESPONSE_CODE,
  USE_3D,
  RND,
  INSTALLMENT,
  AUTHORIZATION_AMOUNT,
  CURRENCY_CODE,
  secretKey,
}: CallbackHashInput): string {
  return sha512Base64(
    [
      MERCHANT_NO,
      REFERENCE_CODE,
      AUTH_CODE,
      RESPONSE_CODE,
      USE_3D,
      RND,
      INSTALLMENT,
      AUTHORIZATION_AMOUNT,
      CURRENCY_CODE,
      secretKey,
    ].join("|"),
  );
}

export type CancelHashInput = {
  sx: string;
  referenceCode: string;
  type: string;
  amount: string;
  trxDate: string;
  secretKey: string;
};

/** İptal / iade servisi hash'i. Sıra: sx|referenceCode|type|amount|trxDate|secretKey */
export function buildCancelHash({
  sx,
  referenceCode,
  type,
  amount,
  trxDate,
  secretKey,
}: CancelHashInput): string {
  return sha512Base64([sx, referenceCode, type, amount, trxDate, secretKey].join("|"));
}

export type ListHashInput = {
  sx: string;
  startDate: string;
  endDate: string;
  clientRefCode: string;
  secretKey: string;
};

/** Raporlama / listeleme servisi hash'i. Sıra: sx|startDate|endDate|clientRefCode|secretKey */
export function buildListHash({
  sx,
  startDate,
  endDate,
  clientRefCode,
  secretKey,
}: ListHashInput): string {
  return sha512Base64([sx, startDate, endDate, clientRefCode, secretKey].join("|"));
}

/** Sabit zamanlı karşılaştırma — uzunluk farkında exception fırlatmaz. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export type PaymentSuccessInput = {
  RESPONSE_CODE?: string | null;
  AUTH_CODE?: string | null;
};

/**
 * Ödeme başarılı mı? Tek kural: RESPONSE_CODE === "2" VE AUTH_CODE geçerli
 * (boş, "0" veya "00" değil). successUrl'e dönmüş olmak başarı anlamına gelmez.
 */
export function isPaymentSuccessful({
  RESPONSE_CODE,
  AUTH_CODE,
}: PaymentSuccessInput): boolean {
  const code = String(RESPONSE_CODE ?? "").trim();
  const auth = String(AUTH_CODE ?? "").trim();
  return code === "2" && auth !== "" && auth !== "0" && auth !== "00";
}
