import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  customerLoginSchema,
  customerProfileSchema,
  customerRegisterSchema,
} from "./customer";

const validRegister = {
  firstName: "Ayşe",
  lastName: "Yılmaz",
  email: "  AYSE@Example.com ",
  phone: "0555 123 45 67",
  password: "gizli-sifre-1",
  confirmPassword: "gizli-sifre-1",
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

  it("rejects a short password", () => {
    const result = customerRegisterSchema.safeParse({
      ...validRegister,
      password: "kisa",
      confirmPassword: "kisa",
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
