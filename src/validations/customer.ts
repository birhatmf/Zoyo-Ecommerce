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
    // Admin ile aynı güç politikası: en az 12 karakter ve 4 karakter
    // sınıfından en az 3'ü (küçük, büyük, rakam, simge).
    password: z
      .string()
      .min(12, "Şifre en az 12 karakter olmalıdır")
      .max(128, "Şifre 128 karakterden uzun olamaz")
      .refine(
        (value) => [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(value)).length >= 3,
        {
          message:
            "Şifre en az 3 farklı karakter sınıfı içermelidir (küçük, büyük, rakam, simge)",
        },
      ),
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
