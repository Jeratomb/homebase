import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps own relative paths", () => {
    expect(safeNext("/einkauf")).toBe("/einkauf");
    expect(safeNext("/einkauf?x=1#a")).toBe("/einkauf?x=1#a");
  });
  it.each(["//evil.com", "https://evil.com", "/\\evil", "javascript:alert(1)", "evil", "", "/a\\b", "/\nfoo", null])(
    "rejects %j",
    (raw) => {
      expect(safeNext(raw)).toBe("/");
    },
  );
});
