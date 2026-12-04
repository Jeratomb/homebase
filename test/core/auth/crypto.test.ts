import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  generateCode,
  hashPassword,
  isTokenFormat,
  randomToken,
  sha256Hex,
  verifyPassword,
} from "@/core/auth/crypto";

const PEPPER = "test-pepper";
const b64u = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

async function hashWithIterations(password: string, iterations: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  const hk = await crypto.subtle.importKey("raw", enc.encode(PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", hk, bits));
  return `v1$${iterations}$${b64u(salt)}$${b64u(mac)}`;
}

describe("tokens", () => {
  it("randomToken is 43 chars base64url and unique", () => {
    const t = randomToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isTokenFormat(t)).toBe(true);
    expect(randomToken()).not.toBe(t);
  });
  it("isTokenFormat rejects bad input", () => {
    expect(isTokenFormat("short")).toBe(false);
    expect(isTokenFormat("!".repeat(43))).toBe(false);
  });
  it("sha256Hex of empty string", async () => {
    expect(await sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
});

describe("generateCode", () => {
  it("gives 6 digits with good spread", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const c = generateCode();
      expect(c).toMatch(/^\d{6}$/);
      seen.add(c);
    }
    expect(seen.size).toBeGreaterThanOrEqual(900);
  });
});

describe("constantTimeEqual", () => {
  it("compares", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("passwords", () => {
  it("hash format and salting", async () => {
    const a = await hashPassword("pw", PEPPER);
    const b = await hashPassword("pw", PEPPER);
    expect(a).toMatch(/^v1\$60000\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });
  it("verifies correct, wrong and different pepper", async () => {
    const h = await hashPassword("pw", PEPPER);
    expect(await verifyPassword("pw", h, PEPPER)).toEqual({ ok: true, needsRehash: false });
    expect((await verifyPassword("nope", h, PEPPER)).ok).toBe(false);
    expect((await verifyPassword("pw", h, "other")).ok).toBe(false);
  });
  it("flags old iteration counts for rehash", async () => {
    const h = await hashWithIterations("pw", 50000);
    expect(await verifyPassword("pw", h, PEPPER)).toEqual({ ok: true, needsRehash: true });
  });
  it("rejects iteration counts above the workerd limit without throwing", async () => {
    const h = await hashPassword("pw", PEPPER);
    const [, , salt, mac] = h.split("$");
    expect(await verifyPassword("pw", `v1$200000$${salt}$${mac}`, PEPPER)).toEqual({ ok: false, needsRehash: false });
  });
  it("malformed hashes fail without throwing", async () => {
    for (const bad of ["", "garbage", "v2$60000$aaaa$bbbb", "v1$abc$aaaa$bbbb", "v1$60000$$"]) {
      expect(await verifyPassword("pw", bad, PEPPER)).toEqual({ ok: false, needsRehash: false });
    }
  });
  // Wall-clock timing on a shared machine: 7-run medians plus a retry absorb scheduler noise.
  it("stored=null costs about as much as a real comparison", { retry: 2 }, async () => {
    const h = await hashPassword("pw", PEPPER);
    const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] as number;
    const time = async (stored: string | null) => {
      const runs: number[] = [];
      for (let i = 0; i < 7; i++) {
        const t = performance.now();
        const r = await verifyPassword("wrong", stored, PEPPER);
        runs.push(performance.now() - t);
        expect(r.ok).toBe(false);
      }
      return median(runs);
    };
    await time(h); // warm-up
    const ratio = (await time(null)) / (await time(h));
    expect(ratio).toBeGreaterThan(0.5);
    expect(ratio).toBeLessThan(2.0);
  });
});
