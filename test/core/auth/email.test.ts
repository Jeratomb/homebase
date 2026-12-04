import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/core/auth/email";

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Anna@Example.DE ")).toBe("anna@example.de");
  });
  it("applies NFKC to full-width characters", () => {
    expect(normalizeEmail("ａｎｎａ@example.de")).toBe("anna@example.de");
  });
  it("keeps plus and dots", () => {
    expect(normalizeEmail("a.b+c@x.de")).toBe("a.b+c@x.de");
  });
  it.each(["no-at", "a@b", "a@@b.de", `${"a".repeat(250)}@x.de`])("rejects %s", (v) => {
    expect(normalizeEmail(v)).toBeNull();
  });
});
