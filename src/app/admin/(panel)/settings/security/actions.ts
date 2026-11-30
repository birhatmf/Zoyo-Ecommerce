"use server";

import "server-only";

import { compare, hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createSession, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validatePasswordPolicy } from "@/lib/security/password";
import { generateTotpSecret, verifyTotpStep } from "@/lib/security/totp";

/**
 * Doğrulanan TOTP kodunun zaman adımını tek kullanımlık olarak tüketir.
 * Eşzamanlı/tekrar isteklerde yalnızca biri başarılı olur.
 */
async function consumeTotpStep(
  adminId: string,
  step: number,
): Promise<boolean> {
  const consumed = await prisma.adminUser.updateMany({
    where: {
      id: adminId,
      OR: [{ totpLastUsedStep: null }, { totpLastUsedStep: { lt: step } }],
    },
    data: { totpLastUsedStep: step },
  });
  return consumed.count > 0;
}

export type SecurityActionState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
  totpSecret?: string;
  otpAuthUrl?: string;
};

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Mevcut şifre zorunludur"),
  newPassword: z.string(),
  confirmPassword: z.string(),
});

// --- Şifre değiştirme ---

function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

export async function changePasswordAction(
  _previousState: SecurityActionState,
  formData: FormData,
): Promise<SecurityActionState> {
  const admin = await requireAdmin();

  const parsed = passwordChangeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: "Lütfen form alanlarını kontrol edin.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { error: "Yeni şifreler eşleşmiyor" };
  }

  const policy = validatePasswordPolicy(parsed.data.newPassword);
  if (!policy.ok) {
    return { error: policy.reason };
  }

  const current = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { passwordHash: true },
  });
  if (!current) return { error: "Hesap bulunamadı" };

  const ok = await compare(parsed.data.currentPassword, current.passwordHash);
  if (!ok) {
    return { error: "Mevcut şifre hatalı" };
  }

  // Oturum sürümünü artırarak bu hesaba ait TÜM eski jetonları (çalınmış
  // oturumlar dahil) geçersiz kılarız; ardından geçerli oturum için yeni
  // sürümle yeniden jeton üretilir ki kullanıcı dışarı atılmasın.
  const updated = await prisma.adminUser.update({
    where: { id: admin.id },
    data: {
      passwordHash: await hash(parsed.data.newPassword, 12),
      sessionVersion: { increment: 1 },
    },
    select: { sessionVersion: true },
  });
  await createSession(admin.id, updated.sessionVersion);
  return { success: "Şifre güncellendi" };
}

// --- 2FA (TOTP) ---

// Adım 1: secret üret, henüz etkinleştirme.
// 2FA zaten etkinse yeniden kayıt KABUL EDİLMEZ: aksi halde ele geçirilmiş bir
// oturum, mevcut TOTP'yi doğrulamadan yeni secret yazarak 2FA'yı devralabilirdi.
// Yeniden kayıt için önce (şifre + kod isteyen) devre dışı bırakma yapılmalı.
export async function startTotpEnrollmentAction(): Promise<SecurityActionState> {
  const admin = await requireAdmin();

  const current = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { totpEnabled: true },
  });
  if (current?.totpEnabled) {
    return {
      error:
        "2FA zaten etkin. Yeniden kurulum için önce 2FA'yı devre dışı bırakın.",
    };
  }

  const secret = generateTotpSecret();

  await prisma.adminUser.update({
    where: { id: admin.id },
    // Yeni secret ile zaman adımı sayacı sıfırlanır.
    data: { totpSecret: secret, totpEnabled: false, totpLastUsedStep: null },
  });

  const otpAuthUrl = `otpauth://totp/${encodeURIComponent(`Pink Home:${admin.email ?? admin.username}`)}?secret=${secret}&issuer=${encodeURIComponent("Pink Home")}&algorithm=SHA1&digits=6&period=30`;

  return { totpSecret: secret, otpAuthUrl };
}

// Adım 2: Kullanıcının girdiği kodu doğrula, TOTP'yi etkinleştir
export async function confirmTotpEnrollmentAction(
  _previousState: SecurityActionState,
  formData: FormData,
): Promise<SecurityActionState> {
  const admin = await requireAdmin();
  const code = z
    .string()
    .trim()
    .regex(/^\d{6}$/, "6 haneli kod giriniz")
    .safeParse(formData.get("code"));
  if (!code.success) {
    return { error: "Geçersiz kod formatı" };
  }

  const current = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { totpSecret: true, totpEnabled: true },
  });
  if (!current?.totpSecret) {
    return { error: "Önce 2FA kurulumunu başlatın" };
  }
  const step = verifyTotpStep(code.data, current.totpSecret);
  if (step === null) {
    return { error: "Kod doğrulanamadı. Tekrar deneyin." };
  }
  // Kurulumda kullanılan kod, girişte tekrar kullanılabilmesin diye tüketilir.
  if (!(await consumeTotpStep(admin.id, step))) {
    return { error: "Bu kod daha önce kullanıldı. Yeni kod bekleyin." };
  }

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { totpEnabled: true, totpVerifiedAt: new Date() },
  });
  revalidatePath("/admin/settings/security");
  return { success: "2FA etkinleştirildi" };
}

// 2FA'yı devre dışı bırakmak için mevcut şifre + TOTP kodu istenir.
// Plain server action — form tarafında redirect/revalidate kullanılır.
export async function disableTotpAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("code") ?? "");

  const current = await prisma.adminUser.findUnique({
    where: { id: admin.id },
    select: { passwordHash: true, totpSecret: true },
  });
  if (!current) return;

  const passwordOk = await compare(password, current.passwordHash);
  const step = current.totpSecret ? verifyTotpStep(code, current.totpSecret) : null;
  if (!passwordOk || step === null) return;

  // Kullanılan kod tekrar girişte kullanılamaz.
  if (!(await consumeTotpStep(admin.id, step))) return;

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: {
      totpSecret: null,
      totpEnabled: false,
      totpVerifiedAt: null,
      totpLastUsedStep: null,
    },
  });
  revalidatePath("/admin/settings/security");
}
