import { afterEach, describe, expect, it, vi } from "vitest";
import { log, type LogFields } from "@/core/log";
import { req, testApp, testSession } from "../helpers";
import { Hono } from "hono";
import type { ModuleEnv } from "@/core/server/types";

afterEach(() => vi.restoreAllMocks());

function lastLine(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  expect(spy).toHaveBeenCalledTimes(1);
  return JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
}

describe("log", () => {
  it("drops fields not on the whitelist", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    log("info", "x", { requestId: "r", email: "a@b.c", body: "hello", nested: { a: 1 } } as unknown as LogFields);
    const out = lastLine(spy);
    expect(out.requestId).toBe("r");
    expect(out).not.toHaveProperty("email");
    expect(out).not.toHaveProperty("body");
    expect(out).not.toHaveProperty("nested");
  });

  it("never logs values longer than 200 chars", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    log("info", "e".repeat(300), { route: "a".repeat(500), status: 200 });
    const out = lastLine(spy);
    expect(out.route).toBe("a".repeat(200) + "…");
    expect(out.event).toBe("e".repeat(200) + "…");
    expect(out.status).toBe(200);
  });

  it("output is single-line JSON with level, event, ts", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    log("warn", "evt", { module: "m" });
    const raw = String(spy.mock.calls[0]?.[0]);
    expect(raw).not.toContain("\n");
    const out = JSON.parse(raw) as Record<string, unknown>;
    expect(out).toMatchObject({ level: "warn", event: "evt", module: "m" });
    expect(typeof out.ts).toBe("number");
  });

  it("maps error level to console.error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log("error", "boom");
    expect(lastLine(spy).level).toBe("error");
  });
});

describe("onError logging", () => {
  it("logs unhandled_error with whitelisted fields only", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const routes = new Hono<ModuleEnv>();
    routes.get("/boom/:id", () => {
      throw new Error("secret detail");
    });
    const app = testApp({ session: testSession(), modules: [{ id: "t", routes }] });
    const res = await req(app, "GET", "/api/t/boom/12345?q=private");
    expect(res.status).toBe(500);
    const out = lastLine(spy);
    expect(out).toMatchObject({ level: "error", event: "unhandled_error", method: "GET", errorName: "Error", requestId: res.headers.get("X-Request-Id") });
    expect(String(out.route)).not.toContain("12345");
    expect(JSON.stringify(out)).not.toContain("secret detail");
    expect(out).not.toHaveProperty("stack");
    expect(out).not.toHaveProperty("message");
  });
});
