"use server";

import "server-only";

import { compare } from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSession, destroySession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  clearAttempts,
  getClientIp,
  isRateLimited,
  recordFailedAttempt,
} from "@/lib/rate-limit";
import { verifyTotpStep } from "@/lib/security/totp";

// Hesap kilitleme eşiği: 10 ardışık başarısız deneme sonrası 15 dk kilitli.
const MAX_FAILED_LOGINS = 10;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
  totp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "TOTP kodu 6 haneli olmalıdır")
    .optional()
    .or(z.literal("")),
});

export async function loginAction(
  _previousState: { error?: string } | undefined,
  formData: FormData,
): Promise<{ error?: string }> {
  const headerList = await headers();
  const ip = getClientIp(headerList);
  const rateKey = `login:${ip}`;
  if (isRateLimited(rateKey)) {
    return { error: "Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin." };
  }

  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
    totp: formData.get("totp") ?? "",
  });
  if (!parsed.success) {
    return { error: "Kullanıcı adı ve şifre gereklidir." };
  }

  const admin = await prisma.adminUser.findFirst({
    where: {
      OR: [{ username: parsed.data.identifier }, { email: parsed.data.identifier }],
    },
  });

  // Kullanıcı var mı / aktif mi / kilitli mi kontrolü
  if (!admin || !admin.active) {
    recordFailedAttempt(rateKey);
    return { error: "Kullanıcı adı veya şifre hatalı." };
  }

  if (admin.lockedUntil && admin.lockedUntil > new Date()) {
    return {
      error: "Hesap geçici olarak kilitli. Lütfen birkaç dakika sonra tekrar deneyin.",
    };
  }

  const passwordOk = await compare(parsed.data.password, admin.passwordHash);
  if (!passwordOk) {
    recordFailedAttempt(rateKey);
    await incrementFailedLogin(admin.id);
    return { error: "Kullanıcı adı veya şifre hatalı." };
  }

  // TOTP doğrulaması — hesap için 2FA etkinse zorunlu
  if (admin.totpEnabled) {
    if (!admin.totpSecret) {
      // Tutarsız durum: enabled=true ama secret yok → 2FA'yı devre dışı bırak
      // ve audit için logla. Giriş reddedilir; admin secret'ı yeniden üretmeli.
      return {
        error:
          "Hesabınız için 2FA yapılandırması bozuk. Yönetici ile iletişime geçin.",
      };
    }
    const totpStep = verifyTotpStep(parsed.data.totp ?? "", admin.totpSecret);
    if (totpStep === null) {
      recordFailedAttempt(rateKey);
      await incrementFailedLogin(admin.id);
      return { error: "TOTP kodu hatalı veya eksik." };
    }

    // RFC 6238 §5.2: bir kod yalnızca bir kez kullanılabilir. Kullanılan zaman
    // adımı koşullu tek bir UPDATE ile sahiplenilir; eşzamanlı isteklerden
    // yalnızca biri başarılı olur, tekrar gönderilen (replay) kod reddedilir.
    const consumed = await prisma.adminUser.updateMany({
      where: {
        id: admin.id,
        OR: [
          { totpLastUsedStep: null },
          { totpLastUsedStep: { lt: totpStep } },
        ],
      },
      data: { totpLastUsedStep: totpStep },
    });
    if (consumed.count === 0) {
      recordFailedAttempt(rateKey);
      await incrementFailedLogin(admin.id);
      return {
        error: "Bu TOTP kodu daha önce kullanıldı. Yeni kod bekleyin.",
      };
    }
  }

  // Başarılı giriş: sayaçları sıfırla. Jeton, güncel oturum sürümüyle
  // imzalanır (arada şifre değiştiyse eski sürüm kullanılmaz).
  const fresh = await prisma.adminUser.update({
    where: { id: admin.id },
    data: { failedLoginCount: 0, lockedUntil: null },
    select: { sessionVersion: true },
  });
  clearAttempts(rateKey);
  await createSession(admin.id, fresh.sessionVersion);
  redirect("/admin");
}

async function incrementFailedLogin(adminId: string): Promise<void> {
  const current = await prisma.adminUser.findUnique({
    where: { id: adminId },
    select: { failedLoginCount: true },
  });
  if (!current) return;
  const nextCount = current.failedLoginCount + 1;
  await prisma.adminUser.update({
    where: { id: adminId },
    data: {
      failedLoginCount: nextCount,
      lockedUntil:
        nextCount >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
    },
  });
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/admin/login");
}
