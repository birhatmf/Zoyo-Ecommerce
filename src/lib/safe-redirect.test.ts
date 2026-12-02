import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { safeRedirectPath } from "./safe-redirect";

const BASE = "https://www.pinkhometr.com.tr";

describe("safeRedirectPath", () => {
  it("accepts a simple internal path", () => {
    assert.equal(safeRedirectPath("/hesabim", BASE), "/hesabim");
  });

  it("preserves query string and hash", () => {
    assert.equal(
      safeRedirectPath("/siparis?foo=1#bar", BASE),
      "/siparis?foo=1#bar",
    );
  });

  it("rejects protocol-relative URLs", () => {
    assert.equal(safeRedirectPath("//evil.com", BASE), null);
  });

  it("rejects backslash bypass that browsers normalize to //", () => {
    // new URL("/\\evil.com", base) → https://evil.com/
    assert.equal(safeRedirectPath("/\\evil.com", BASE), null);
    assert.equal(safeRedirectPath("\\\\evil.com", BASE), null);
    assert.equal(safeRedirectPath("/\\/evil.com", BASE), null);
  });

  it("rejects absolute URLs", () => {
    assert.equal(safeRedirectPath("https://evil.com", BASE), null);
    assert.equal(safeRedirectPath("http://evil.com/hesabim", BASE), null);
  });

  it("rejects dangerous schemes", () => {
    assert.equal(safeRedirectPath("javascript:alert(1)", BASE), null);
    assert.equal(safeRedirectPath("data:text/html,<script>", BASE), null);
  });

  it("rejects control characters and newlines", () => {
    assert.equal(safeRedirectPath("/hesabim\nSet-Cookie: x", BASE), null);
    assert.equal(safeRedirectPath("/hesabim\u0000", BASE), null);
    assert.equal(safeRedirectPath("/hesa\tbim", BASE), null);
  });

  it("rejects empty, whitespace and non-string values", () => {
    assert.equal(safeRedirectPath("", BASE), null);
    assert.equal(safeRedirectPath("   ", BASE), null);
    assert.equal(safeRedirectPath(null, BASE), null);
    assert.equal(safeRedirectPath(undefined, BASE), null);
    assert.equal(safeRedirectPath(42, BASE), null);
  });

  it("rejects userinfo tricks and host confusion", () => {
    assert.equal(safeRedirectPath("/@evil.com", BASE), "/@evil.com");
    assert.equal(safeRedirectPath("/..//evil.com", BASE), null);
    assert.equal(safeRedirectPath("/%2F%2Fevil.com", BASE), "/%2F%2Fevil.com");
  });
});
