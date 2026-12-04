import { describe, expect, it } from "vitest";
import { createDeps } from "@/core/auth/deps";

const base = { PASSWORD_PEPPER: "p", TURNSTILE_SECRET: "t", APP_ORIGIN: "http://localhost:8787" } as unknown as Cloudflare.Env;

describe("createDeps", () => {
  it("returns the four members when complete", () => {
    const d = createDeps(base);
    expect(Object.keys(d).sort()).toEqual(["isPwned", "mailer", "now", "verifyTurnstile"]);
    expect(typeof d.now()).toBe("number");
  });
  it.each(["PASSWORD_PEPPER", "TURNSTILE_SECRET"])("throws config_missing for missing/empty %s", (k) => {
    expect(() => createDeps({ ...base, [k]: undefined })).toThrow(`config_missing:${k}`);
    expect(() => createDeps({ ...base, [k]: "" })).toThrow(`config_missing:${k}`);
  });
});
