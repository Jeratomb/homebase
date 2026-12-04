import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { onError, ApiError } from "@/core/server/errors";
import { clientIp, rateLimit } from "@/core/server/middleware/rate-limit";
import type { AppEnv } from "@/core/server/types";

function fake(success: boolean) {
  const limit = vi.fn(async (opts: { key: string }) => ({ success, key: opts.key }));
  return { limit } as unknown as RateLimit & { limit: typeof limit };
}

function appWith(binding: RateLimit, key: (c: never) => string | null, retry?: number) {
  const app = new Hono<AppEnv>();
  app.onError(onError);
  app.use("*", rateLimit(() => binding, key as never, retry));
  app.get("/x", (c) => c.json({ ok: true }));
  return app;
}

describe("rateLimit", () => {
  it("429 with Retry-After 60 by default when limiter rejects", async () => {
    const app = appWith(fake(false), () => "k");
    const res = await app.request("/x");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
    expect(res.headers.get("Retry-After")).toBe("60");
  });
  it("custom retryAfterSec", async () => {
    const res = await appWith(fake(false), () => "k", 30).request("/x");
    expect(res.headers.get("Retry-After")).toBe("30");
  });
  it("passes through on success and forwards the key", async () => {
    const b = fake(true);
    const res = await appWith(b, () => "abc").request("/x");
    expect(res.status).toBe(200);
    expect(b.limit).toHaveBeenCalledWith({ key: "abc" });
  });
  it("null key skips the limiter", async () => {
    const b = fake(false);
    const res = await appWith(b, () => null).request("/x");
    expect(res.status).toBe(200);
    expect(b.limit).not.toHaveBeenCalled();
  });
});

describe("ApiError Retry-After", () => {
  it("sets header when retryAfterSec given, none otherwise", async () => {
    const app = new Hono<AppEnv>();
    app.onError(onError);
    app.get("/a", () => { throw new ApiError(429, "x", { retryAfterSec: 5 }); });
    app.get("/b", () => { throw new ApiError(503, "y"); });
    const a = await app.request("/a");
    expect(a.status).toBe(429);
    expect(a.headers.get("Retry-After")).toBe("5");
    const b = await app.request("/b");
    expect(b.status).toBe(503);
    expect(b.headers.has("Retry-After")).toBe(false);
  });
});

describe("clientIp", () => {
  it("uses CF-Connecting-IP, else unknown", async () => {
    const app = new Hono<AppEnv>();
    app.get("/ip", (c) => c.text(clientIp(c)));
    const r1 = await app.request("/ip", { headers: { "CF-Connecting-IP": "1.2.3.4" } });
    expect(await r1.text()).toBe("1.2.3.4");
    expect(await (await app.request("/ip")).text()).toBe("unknown");
  });
});
