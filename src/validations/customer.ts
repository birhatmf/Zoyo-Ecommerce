import { z } from "zod";

import { trPhoneWithRawSchema } from "@/validations/order";

// Storefront müşteri üyeliği doğrulaması.
// E-posta doğrulama adımı bilinçli olarak yoktur: kayıt anında hesap aktiftir.

export const customerRegisterSchema = z
  .object({
    firstName: z.string().trim().min(2, "Ad en az 2 karakter olmalıdır").max(100),
    lastName: z.string().trim().min(2, "Soyad en az 2 karakter olmalıdır").max(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, "E-posta adresi giriniz")
      .email("Geçerli bir e-posta giriniz")
      .max(200),
    phone: trPhoneWithRawSchema.optional().or(z.literal("")),
    password: z.string().min(8, "Şifre en az 8 karakter olmalıdır").max(128),
    confirmPassword: z.string().min(1, "Şifreyi tekrar giriniz"),
    acceptKvkk: z.literal(true, {
      message: "KVKK aydınlatma metnini kabul etmelisiniz",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Şifreler eşleşmiyor",
  });

export type CustomerRegisterInput = z.infer<typeof customerRegisterSchema>;

export const customerLoginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, "E-posta adresi giriniz").email("Geçerli bir e-posta giriniz"),
  password: z.string().min(1, "Şifre giriniz"),
});

export type CustomerLoginInput = z.infer<typeof customerLoginSchema>;

export const customerProfileSchema = z.object({
  firstName: z.string().trim().min(2, "Ad en az 2 karakter olmalıdır").max(100),
  lastName: z.string().trim().min(2, "Soyad en az 2 karakter olmalıdır").max(100),
  phone: trPhoneWithRawSchema.optional().or(z.literal("")),
});

export type CustomerProfileInput = z.infer<typeof customerProfileSchema>;
