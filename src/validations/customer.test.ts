import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  customerLoginSchema,
  customerProfileSchema,
  customerRegisterSchema,
} from "./customer";

// 12+ karakter ve en az 3 karakter sınıfı (admin politikasıyla aynı).
const validRegister = {
  firstName: "Ayşe",
  lastName: "Yılmaz",
  email: "  AYSE@Example.com ",
  phone: "0555 123 45 67",
  password: "Gizli-Sifre-1",
  confirmPassword: "Gizli-Sifre-1",
  acceptKvkk: true,
};

describe("customerRegisterSchema", () => {
  it("accepts a valid registration without any email verification step", () => {
    const result = customerRegisterSchema.safeParse(validRegister);
    assert.equal(result.success, true);
    if (!result.success) return;
    // E-posta normalize edilir; doğrulama bayrağı gibi bir alan YOKTUR.
    assert.equal(result.data.email, "ayse@example.com");
    assert.equal("emailVerified" in result.data, false);
    // Telefon normalize edilmiş biçimde taşınır.
    assert.deepEqual(result.data.phone, {
      raw: "05551234567",
      normalized: "+905551234567",
    });
  });

  it("rejects mismatched passwords", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      confirmPassword: "baska-sifre-1",
    });
    assert.equal(result.success, false);
  });

  it("rejects a password shorter than 12 characters", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      password: "Kisa-Sifre1",
      confirmPassword: "Kisa-Sifre1",
    });
    assert.equal(result.success, false);
  });

  it("rejects a 12+ char password with fewer than 3 character classes", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      password: "sadece-kucuk-harf",
      confirmPassword: "sadece-kucuk-harf",
    });
    assert.equal(result.success, false);
  });

  it("enforces the same policy as the admin password rules", () => {
    // validatePasswordPolicy ile aynı: 12 karakter + 3 sınıf.
    const weak = "password1234";
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      password: weak,
      confirmPassword: weak,
    });
    assert.equal(result.success, false);
  });

  it("requires KVKK acceptance", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      acceptKvkk: false,
    });
    assert.equal(result.success, false);
  });

  it("allows an empty optional phone", () => {
    const result = customerRegisterSchema.safeParse({ ...validRegister, phone: "" });
    assert.equal(result.success, true);
    if (result.success) assert.equal(result.data.phone, "");
  });

  it("rejects an invalid email", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      email: "gecersiz",
    });
    assert.equal(result.success, false);
  });
});

describe("customerLoginSchema", () => {
  it("normalizes the email", () => {
    const result = customerLoginSchema.safeParse({
      email: "  USER@Site.COM ",
      password: "x",
    });
    assert.equal(result.success, true);
    if (result.success) assert.equal(result.data.email, "user@site.com");
  });

  it("requires a password", () => {
    const result = customerLoginSchema.safeParse({
      email: "user@site.com",
      password: "",
    });
    assert.equal(result.success, false);
  });
});

describe("customerProfileSchema", () => {
  it("accepts updated name fields", () => {
    const result = customerProfileSchema.safeParse({
      firstName: "Mehmet",
      lastName: "Demir",
      phone: "",
    });
    assert.equal(result.success, true);
  });
});
