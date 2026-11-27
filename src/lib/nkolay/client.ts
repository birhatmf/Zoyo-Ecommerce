import "server-only";

import { requireNkolayConfig } from "./config";
import { buildCancelHash, buildListHash, buildRequestHash, formatTurkeyDate } from "./hash";

export type PaymentMethod = "CARD" | "TRANSFER";

export type NkolayFormFields = Record<string, string>;

export type NkolayPaymentForm = {
  paymentUrl: string;
  fields: NkolayFormFields;
};

export type BuildFormInput = {
  clientRefCode: string;
  /** "1250.00" formatında, nokta ayraçlı tutar. */
  amount: string;
  cardHolderIp: string;
  successUrl: string;
  failUrl: string;
  customerKey?: string;
  /** Seçilen taksit sayısı (1 = tek çekim). Oran banka panelinde tanımlıdır. */
  installment?: number;
};

/**
 * Ortak Ödeme Sayfası için POST edilecek alanları üretir.
 * Kart numarası/CVV burada yok — kart bilgisi yalnızca bankanın sayfasında
 * girilir (PCI DSS yükü üye işyerine geçmez).
 */
export async function buildPaymentForm({
  clientRefCode,
  amount,
  cardHolderIp,
  successUrl,
  failUrl,
  customerKey = "",
  installment,
}: BuildFormInput): Promise<NkolayPaymentForm> {
  const config = await requireNkolayConfig();
  const rnd = formatTurkeyDate();

  const hashDataV2 = buildRequestHash({
    sx: config.sx,
    clientRefCode,
    amount,
    successUrl,
    failUrl,
    rnd,
    customerKey,
    secretKey: config.secretKey,
  });

  const fields: NkolayFormFields = {
    sx: config.sx,
    successUrl,
    failUrl,
    amount,
    currencyCode: "949",
    clientRefCode,
    use3D: "true",
    transactionType: "SALES",
    rnd,
    cardHolderIP: cardHolderIp,
    hashDataV2,
  };

  // customerKey yalnızca kart saklama kullanılıyorsa gönderilir.
  if (customerKey) fields.customerKey = customerKey;
  // Taksit: banka bu sayıyı kullanır; tutar/oran Nkolay panelindeki tanıma
  // göre ödeme sayfasında hesaplanır. Yalnızca izin verilen sayılar gönderilir.
  if (installment && config.installments.includes(installment) && installment > 1) {
    fields.instalments = String(installment);
  }
  // Opsiyonel temsilci alanları: env'de tanımlıysa gönderilir.
  if (config.agentCode) fields.agentCode = config.agentCode;
  if (config.merchantCustomerNo) fields.MerchantCustomerNo = config.merchantCustomerNo;

  return { paymentUrl: config.baseUrl, fields };
}

export type NkolayServiceResult = {
  ok: boolean;
  status: number;
  data: unknown;
  error?: string;
};

async function postVpos(
  path: string,
  params: Record<string, string>,
): Promise<NkolayServiceResult> {
  const config = await requireNkolayConfig();
  const url = `${config.baseUrl.replace(/\/+$/, "")}${path}`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });

    const text = await response.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      // Banka bazen düz metin/HTML döner.
    }

    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bilinmeyen hata";
    return { ok: false, status: 0, data: null, error: message };
  }
}

/**
 * İptal / iade. `type`: "cancel" (gün sonu öncesi iptal) veya "refund" (iade).
 * Uç nokta yolu Paynkolay dokümanındaki iptal/iade servisinden gelir; canlıya
 * çıkmadan önce test ortamında doğrulanmalıdır (bkz. plan «doğrulama»).
 */
export async function cancelOrRefundPayment(input: {
  referenceCode: string;
  type: "cancel" | "refund";
  amount: string;
  trxDate: string;
}): Promise<NkolayServiceResult> {
  const config = await requireNkolayConfig();
  if (!config.sxCancel) {
    return { ok: false, status: 500, data: null, error: "NKOLAY_SX_CANCEL tanımlı değil" };
  }

  const hashDataV2 = buildCancelHash({
    sx: config.sxCancel,
    referenceCode: input.referenceCode,
    type: input.type,
    amount: input.amount,
    trxDate: input.trxDate,
    secretKey: config.secretKey,
  });

  return postVpos("/Vpos/v1/Cancel", {
    sx: config.sxCancel,
    referenceCode: input.referenceCode,
    type: input.type,
    amount: input.amount,
    trxDate: input.trxDate,
    hashDataV2,
  });
}

/** İşlem listeleme / sorgulama. */
export async function listTransactions(input: {
  startDate: string;
  endDate: string;
  clientRefCode?: string;
}): Promise<NkolayServiceResult> {
  const config = await requireNkolayConfig();
  if (!config.sxList) {
    return { ok: false, status: 500, data: null, error: "NKOLAY_SX_LIST tanımlı değil" };
  }

  const clientRefCode = input.clientRefCode ?? "";
  const hashDataV2 = buildListHash({
    sx: config.sxList,
    startDate: input.startDate,
    endDate: input.endDate,
    clientRefCode,
    secretKey: config.secretKey,
  });

  return postVpos("/Vpos/v1/List", {
    sx: config.sxList,
    startDate: input.startDate,
    endDate: input.endDate,
    clientRefCode,
    hashDataV2,
  });
}
