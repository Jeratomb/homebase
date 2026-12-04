import { describe, expect, it } from "vitest";
import { normalizeEmail as normalizeTs } from "../../src/core/auth/email";
import { assertCliSafeEmail, normalizeEmail } from "../../scripts/lib/email.mjs";

describe("assertCliSafeEmail", () => {
  it.each(["x'@y.de", "x;drop@y.de", "x y@z.de", 'x"@y.de', "x\n@y.de", "x\u0000@y.de"])(
    "throws for %j",
    (v) => {
      expect(() => assertCliSafeEmail(v)).toThrow();
    },
  );
  it("throws for addresses longer than 254 chars", () => {
    expect(() => assertCliSafeEmail(`${"a".repeat(250)}@x.de`)).toThrow();
  });
  it("accepts a plain address", () => {
    expect(() => assertCliSafeEmail("anna.b+1@example.de")).not.toThrow();
  });
});

describe("normalizeEmail parity with src/core/auth/email.ts", () => {
  it.each([
    "  Anna@Example.DE ",
    "ａｎｎａ@example.de",
    "a.b+c@x.de",
    "no-at",
    "a@b",
    "a@@b.de",
    `${"a".repeat(250)}@x.de`,
  ])("agrees on %j", (v) => {
    expect(normalizeEmail(v)).toBe(normalizeTs(v));
  });
});
