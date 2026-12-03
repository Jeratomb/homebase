import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("pre-commit hook", () => {
  it("is recorded as executable (100755) in the git index", () => {
    const out = execFileSync("git", ["ls-files", "-s", ".githooks/pre-commit"], { encoding: "utf8" });
    expect(out.startsWith("100755 ")).toBe(true);
  });
});
