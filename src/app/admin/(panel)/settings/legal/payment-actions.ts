"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireRole } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { saveNkolaySettings } from "@/lib/nkolay/config";
import { parseInstallments } from "@/lib/nkolay/constants";

export type NkolaySettingsState = {
  error?: string;
  saved?: boolean;
  fieldErrors?: Record<string, string>;
};

const formSchema = z.object({
  baseUrl: z
    .string()
    .trim()
    .min(1, "Ödeme adresi zorunludur")
    .url("Geçerli bir adres giriniz (https://...)")
    .refine((value) => value.startsWith("https://"), {
      message: "Ödeme adresi https:// ile başlamalıdır",
    }),
  sx: z.string().trim().max(4000).optional().or(z.literal("")),
  sxCancel: z.string().trim().max(4000).optional().or(z.literal("")),
  sxList: z.string().trim().max(4000).optional().or(z.literal("")),
  secretKey: z.string().trim().max(500).optional().or(z.literal("")),
  agentCode: z.string().trim().max(100).optional().or(z.literal("")),
  merchantCustomerNo: z.string().trim().max(100).optional().or(z.literal("")),
  cardPaymentEnabled: z.boolean(),
  installments: z.string().trim().max(200).optional().or(z.literal("")),
  clearSecrets: z.boolean(),
});

export async function saveNkolaySettingsAction(
  _previousState: NkolaySettingsState,
  formData: FormData,
): Promise<NkolaySettingsState> {
  const admin = await requireRole("ADMIN");
  if (!admin) return { error: "Bu işlem için yetkiniz yok." };

  const parsed = formSchema.safeParse({
    baseUrl: formData.get("baseUrl") ?? "",
    sx: formData.get("sx") ?? "",
    sxCancel: formData.get("sxCancel") ?? "",
    sxList: formData.get("sxList") ?? "",
    secretKey: formData.get("secretKey") ?? "",
    agentCode: formData.get("agentCode") ?? "",
    merchantCustomerNo: formData.get("merchantCustomerNo") ?? "",
    cardPaymentEnabled: formData.get("cardPaymentEnabled") === "on",
    installments: formData.get("installments") ?? "",
    clearSecrets: formData.get("clearSecrets") === "on",
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { error: "Lütfen alanları kontrol edin.", fieldErrors };
  }

  // Taksit listesi: 1..24 arası, tekilleştirilmiş, sıralı.
  const installments = parseInstallments(parsed.data.installments);
  if (installments.length === 0) {
    return {
      error: "Lütfen en az bir taksit sayısı girin.",
      fieldErrors: { installments: "En az bir taksit sayısı gerekli." },
    };
  }

  try {
    await saveNkolaySettings({ ...parsed.data, installments });
  } catch (error) {
    console.error("Nkolay settings save failed:", error);
    return { error: "Ayarlar kaydedilemedi. Lütfen tekrar deneyin." };
  }

  // Sırlar audit metadata'sına YAZILMAZ — yalnızca hangi alanların
  // güncellendiği kaydedilir.
  await recordAudit({
    actor: admin,
    action: "UPDATE",
    entityType: "SiteSetting",
    entityId: "nkolay",
    summary: "Nkolay sanal POS ayarları güncellendi",
    metadata: {
      baseUrl: parsed.data.baseUrl,
      cleared: parsed.data.clearSecrets,
      updatedSecrets: [
        parsed.data.sx ? "sx" : null,
        parsed.data.sxCancel ? "sxCancel" : null,
        parsed.data.sxList ? "sxList" : null,
        parsed.data.secretKey ? "secretKey" : null,
      ].filter(Boolean),
    },
  });

  revalidatePath("/admin/settings/legal");
  revalidatePath("/siparis");
  return { saved: true };
}
