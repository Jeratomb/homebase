import { describe, expect, it } from "vitest";
import { createTurnstileVerifier } from "@/core/auth/turnstile";

const reply = (json: unknown, status = 200) => async () => new Response(JSON.stringify(json), { status });

describe("turnstile", () => {
  it("true on success:true, false on success:false", async () => {
    expect(await createTurnstileVerifier("s", reply({ success: true }))("t", "1.2.3.4")).toBe(true);
    expect(await createTurnstileVerifier("s", reply({ success: false }))("t", "1.2.3.4")).toBe(false);
  });
  it("sends secret, response, remoteip", async () => {
    let seen = "";
    const f = (async (_u: unknown, init?: RequestInit) => {
      seen = String(init?.body);
      return new Response('{"success":true}');
    }) as typeof fetch;
    await createTurnstileVerifier("sec", f)("tok", "9.9.9.9");
    const p = new URLSearchParams(seen);
    expect([p.get("secret"), p.get("response"), p.get("remoteip")]).toEqual(["sec", "tok", "9.9.9.9"]);
  });
  it("fails closed on throw, non-2xx, bad JSON", async () => {
    const boom = (async () => { throw new Error("net"); }) as typeof fetch;
    expect(await createTurnstileVerifier("s", boom)("t", "i")).toBe(false);
    expect(await createTurnstileVerifier("s", reply({ success: true }, 500) as typeof fetch)("t", "i")).toBe(false);
    const bad = (async () => new Response("nope")) as typeof fetch;
    expect(await createTurnstileVerifier("s", bad)("t", "i")).toBe(false);
  });
  it("empty token is false without fetching", async () => {
    let called = false;
    const f = (async () => { called = true; return new Response("{}"); }) as typeof fetch;
    expect(await createTurnstileVerifier("s", f)("", "i")).toBe(false);
    expect(called).toBe(false);
  });
});
