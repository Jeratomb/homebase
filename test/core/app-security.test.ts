import { Hono } from "hono";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/core/server/errors";
import type { ModuleEnv, ServerModule } from "@/core/server/types";
import { req, testApp, testSession } from "../helpers";

const session = testSession();

function moduleWith(setup: (r: Hono<ModuleEnv>) => void): ServerModule {
  const routes = new Hono<ModuleEnv>();
  setup(routes);
  return { id: "t", routes };
}

afterEach(() => vi.restoreAllMocks());

describe("secured app factory", () => {
  it("health is public", async () => {
    const res = await req(testApp(), "GET", "/api/health");
    expect(res.status).toBe(200);
  });

  it("protected by default", async () => {
    const res = await req(testApp(), "GET", "/api/anything");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("unknown api route returns JSON 404", async () => {
    const res = await req(testApp({ session }), "GET", "/api/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("rejects POST without Origin", async () => {
    const res = await req(testApp({ session }), "POST", "/api/health", { origin: null });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden_origin" });
  });

  it("rejects POST with foreign Origin", async () => {
    const res = await req(testApp({ session }), "POST", "/api/health", { origin: "https://evil.example" });
    expect(res.status).toBe(403);
  });

  it("allows GET without Origin", async () => {
    const res = await req(testApp(), "GET", "/api/health", { origin: null });
    expect(res.status).toBe(200);
  });

  it("rejects body over 100 KB", async () => {
    const res = await req(testApp({ session }), "POST", "/api/anything", { body: "x".repeat(101 * 1024) });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "payload_too_large" });
  });

  it("sets security headers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = moduleWith((r) =>
      r.get("/boom", () => {
        throw new Error("x");
      }),
    );
    const responses = [
      await req(testApp({ session, modules: [boom] }), "GET", "/api/t/boom"),
      await req(testApp(), "GET", "/api/health"),
      await req(testApp(), "GET", "/api/anything"),
      await req(testApp({ session }), "GET", "/api/nope"),
      await req(testApp({ session }), "POST", "/api/anything", { body: "x".repeat(101 * 1024) }),
      await req(testApp({ session }), "POST", "/api/health", { origin: null }),
    ];
    for (const res of responses) {
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(res.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      const csp = res.headers.get("Content-Security-Policy") ?? "";
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("api responses are not cached", async () => {
    expect((await req(testApp(), "GET", "/api/health")).headers.get("Cache-Control")).toBe("no-store");
    expect((await req(testApp(), "GET", "/api/anything")).headers.get("Cache-Control")).toBe("no-store");
  });

  it("request id header", async () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = moduleWith((r) =>
      r.get("/boom", () => {
        throw new Error("x");
      }),
    );
    for (const res of [
      await req(testApp({ session, modules: [boom] }), "GET", "/api/t/boom"),
      await req(testApp(), "GET", "/api/health"),
      await req(testApp(), "GET", "/api/anything"),
      await req(testApp({ session }), "GET", "/api/nope"),
    ]) {
      expect(res.headers.get("X-Request-Id")).toMatch(uuid);
    }
  });

  it("request id on raw Response", async () => {
    const app = testApp({ session, modules: [moduleWith((r) => r.get("/raw", () => new Response("hi")))] });
    const res = await req(app, "GET", "/api/t/raw");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rejects POST without Origin when APP_ORIGIN is unset", async () => {
    const res = await testApp({ session }).request(
      "http://localhost/api/health",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
      { ...env, APP_ORIGIN: undefined },
    );
    expect(res.status).toBe(403);
  });

  it("masks internal errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = testApp({
      session,
      modules: [
        moduleWith((r) =>
          r.get("/boom", () => {
            throw new Error("secret detail");
          }),
        ),
      ],
    });
    const res = await req(app, "GET", "/api/t/boom");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("secret detail");
    expect(JSON.parse(text)).toEqual({ error: "internal_error", requestId: res.headers.get("X-Request-Id") });
  });

  it("ApiError maps to status", async () => {
    const app = testApp({
      session,
      modules: [
        moduleWith((r) =>
          r.get("/c", () => {
            throw new ApiError(409, "conflict");
          }),
        ),
      ],
    });
    const res = await req(app, "GET", "/api/t/c");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "conflict" });
  });
});
