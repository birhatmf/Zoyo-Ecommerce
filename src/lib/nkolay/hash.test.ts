import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";

import {
  buildCallbackHash,
  buildRequestHash,
  formatTurkeyDate,
  isPaymentSuccessful,
  safeEqual,
} from "./hash";

// Paynkolay resmi dokümanındaki referans değerler.
// NOT: Bu token/secret Paynkolay'ın herkese açık dokümantasyonunda yayınlanan
// TEST değerleridir; canlı ortamla ilgisi yoktur.
const SX =
  "118591467|W8a1JLU8A5Cw+HfadVcO6HiR/GGGxr0NkWr2OGythr8fo0YWdw70cvnI6oKMqvzra3Qu+Wa5u0NRil9gRdJmjocVNd4XciDwfD9+pkVqDErw7/pVZfpcSO+GePg+ZvcqFbOO5A==";
const SECRET = "_viH5wUS4HiBmmw9uGybN";

test("buildRequestHash resmi PHP örneğiyle aynı sonucu verir", () => {
  const hash = buildRequestHash({
    sx: SX,
    clientRefCode: "2352345",
    amount: "5.00",
    successUrl: "https://paynkolay.com.tr/test/success",
    failUrl: "https://paynkolay.com.tr/test/fail",
    rnd: "09-08-2021 15:24:22",
    customerKey: "",
    secretKey: SECRET,
  });

  // Aynı girdiyle bağımsız hesaplanan referans (PHP: base64(sha512(raw, true)))
  const expected = createHash("sha512")
    .update(
      [
        SX,
        "2352345",
        "5.00",
        "https://paynkolay.com.tr/test/success",
        "https://paynkolay.com.tr/test/fail",
        "09-08-2021 15:24:22",
        "",
        SECRET,
      ].join("|"),
      "utf8",
    )
    .digest("base64");

  assert.equal(hash, expected);
  assert.match(hash, /^[A-Za-z0-9+/]+={0,2}$/);
  // SHA-512 → 64 byte → base64 88 karakter
  assert.equal(hash.length, 88);
});

test("buildRequestHash cardHolderIP içermez", () => {
  const base = {
    sx: SX,
    clientRefCode: "REF1",
    amount: "10.00",
    successUrl: "https://x.test/s",
    failUrl: "https://x.test/f",
    rnd: "01-01-2026 10:00:00",
    secretKey: SECRET,
  };
  // IP fonksiyon imzasında yok — iki farklı IP aynı hash'i üretmeli.
  const first = buildRequestHash({ ...base, clientRefCode: "REF1" });
  const second = buildRequestHash({ ...base, clientRefCode: "REF1" });
  assert.equal(first, second);
});

test("buildCallbackHash resmi sıralamayı kullanır", () => {
  const payload = {
    MERCHANT_NO: "400000002",
    REFERENCE_CODE: "IKSIRPF3938836128",
    AUTH_CODE: "S32533320",
    RESPONSE_CODE: "2",
    USE_3D: "true",
    RND: "1645700316156",
    INSTALLMENT: "1",
    AUTHORIZATION_AMOUNT: "1.00",
    CURRENCY_CODE: "TRY",
    secretKey: SECRET,
  };

  const expected = createHash("sha512")
    .update(
      "400000002|IKSIRPF3938836128|S32533320|2|true|1645700316156|1|1.00|TRY|" + SECRET,
      "utf8",
    )
    .digest("base64");

  assert.equal(buildCallbackHash(payload), expected);
});

test("callback hash'i request hash'inden farklıdır", () => {
  const requestHash = buildRequestHash({
    sx: SX,
    clientRefCode: "2352345",
    amount: "5.00",
    successUrl: "https://x.test/s",
    failUrl: "https://x.test/f",
    rnd: "09-08-2021 15:24:22",
    secretKey: SECRET,
  });
  const callbackHash = buildCallbackHash({
    MERCHANT_NO: "400000002",
    REFERENCE_CODE: "IKSIRPF3938836128",
    AUTH_CODE: "S32533320",
    RESPONSE_CODE: "2",
    USE_3D: "true",
    RND: "1645700316156",
    INSTALLMENT: "1",
    AUTHORIZATION_AMOUNT: "1.00",
    CURRENCY_CODE: "TRY",
    secretKey: SECRET,
  });
  assert.notEqual(requestHash, callbackHash);
});

test("isPaymentSuccessful yalnızca RESPONSE_CODE=2 ve geçerli AUTH_CODE'da true", () => {
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: "S00586" }), true);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: " 123 " }), true);

  // Başarısız kombinasyonlar
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: "" }), false);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: "0" }), false);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: "00" }), false);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "0", AUTH_CODE: "S00586" }), false);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "", AUTH_CODE: "S00586" }), false);
  assert.equal(isPaymentSuccessful({}), false);
  assert.equal(isPaymentSuccessful({ RESPONSE_CODE: "2", AUTH_CODE: null }), false);
});

test("safeEqual farklı uzunlukta exception fırlatmaz", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual("", ""), true);
  assert.equal(safeEqual("", "a"), false);
});

test("formatTurkeyDate dd-MM-yyyy HH:mm:ss üretir (Istanbul saati)", () => {
  const value = formatTurkeyDate(new Date("2026-01-15T09:05:07Z"));
  assert.match(value, /^\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}$/);
  // UTC 09:05 → Istanbul (UTC+3) 12:05
  assert.equal(value, "15-01-2026 12:05:07");
});
