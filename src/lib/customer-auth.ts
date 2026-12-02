import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

import { prisma } from "@/lib/prisma";

// Admin oturumundan (`src/lib/auth.ts`) tamamen ayrı bir çerez ve gizli anahtar
// alanı kullanılır. Kullanıcı tarafı oturum ile yönetim oturumu birbirine
// karışmaz: biri iptal edildiğinde diğeri etkilenmez.
const COOKIE_NAME = "zoyo_customer_session";
const SESSION_DAYS = 30;

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set (min 32 chars)");
  }
  // Aynı AUTH_SECRET kullanılsa bile imza bağlamı ayrıştırılır; admin jetonu
  // müşteri jetonu olarak kabul edilemez.
  return new TextEncoder().encode(`customer:${secret}`);
}

export async function createCustomerSession(
  customerId: string,
  sessionVersion = 0,
): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const token = await new SignJWT({ sub: customerId, ver: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getSecretKey());

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCustomerSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

type SessionPayload = { customerId: string; version: number };

async function getCustomerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.sub !== "string") return null;
    const version = typeof payload.ver === "number" ? payload.ver : 0;
    return { customerId: payload.sub, version };
  } catch {
    return null;
  }
}

/**
 * İmzası geçerli oturum + aktif müşteri + jetonun üretildiği oturum sürümü
 * hesaptaki `sessionVersion` ile aynı olmalı. E-posta doğrulaması aranmaz —
 * hesap kayıt anında kullanılabilir.
 *
 * `cache` ile aynı istek içinde (Header + sayfa) tekrar eden DB sorgusu önlenir.
 */
export const getVerifiedCustomer = cache(async () => {
  const session = await getCustomerSession();
  if (!session) return null;

  return prisma.customer.findFirst({
    where: {
      id: session.customerId,
      active: true,
      sessionVersion: session.version,
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      phoneNormalized: true,
      createdAt: true,
    },
  });
});
