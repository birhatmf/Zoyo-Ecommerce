import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { isSafeRelativePath, safeUrlSchema } from "./media-url";

describe("isSafeRelativePath", () => {
  it("kabul eder: tek eğik çizgiyle başlayan yollar", () => {
    assert.equal(isSafeRelativePath("/api/media/a.webp"), true);
    assert.equal(isSafeRelativePath("/urunler"), true);
  });

  it("reddeder: protokol-göreli ve ters eğik çizgili yollar", () => {
    assert.equal(isSafeRelativePath("//evil.example/x.jpg"), false);
    assert.equal(isSafeRelativePath("/\\evil.example/x.jpg"), false);
    assert.equal(isSafeRelativePath("https://evil.example/x.jpg"), false);
    assert.equal(isSafeRelativePath(""), false);
  });
});

describe("safeUrlSchema", () => {
  it("reddeder: protokol-göreli URL (açık yönlendirme)", () => {
    assert.equal(safeUrlSchema.safeParse("//evil.example").success, false);
    assert.equal(safeUrlSchema.safeParse("/\\evil.example").success, false);
  });

  it("reddeder: javascript: şeması", () => {
    assert.equal(
      safeUrlSchema.safeParse("javascript:alert(1)").success,
      false,
    );
  });

  it("kabul eder: göreli yol, https, mailto ve tel", () => {
    assert.equal(safeUrlSchema.safeParse("/urunler").success, true);
    assert.equal(safeUrlSchema.safeParse("https://example.com").success, true);
    assert.equal(safeUrlSchema.safeParse("mailto:a@b.co").success, true);
    assert.equal(safeUrlSchema.safeParse("tel:+905551112233").success, true);
  });
});
