import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { deviceLabel } from "@/core/auth/device";
import {
  clearSessionCookie,
  createSession,
  resolveSession,
  revokeAllSessions,
  revokeSession,
  setElevated,
  setSessionCookie,
} from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import { users } from "@/core/db/schema";
import { createApp } from "@/core/server/app";
import type { AppEnv, HouseholdSession, ModuleEnv, Session } from "@/core/server/types";
import { seedHousehold } from "../../helpers";

const DAY = 86_400_000;

async function seedUser(householdId: string | null = null): Promise<string> {
  const id = crypto.randomUUID();
  await getDb(env.DB)
    .insert(users)
    .values({
      id,
      email: `${id}@example.test`,
      passwordHash: "x",
      householdId,
      role: householdId ? "founder" : null,
      createdAt: Date.now(),
      passwordChangedAt: Date.now(),
    });
  return id;
}

function ipHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { Origin: "http://localhost:5173", "CF-Connecting-IP": crypto.randomUUID(), ...extra };
}

function build() {
  const routes = new Hono<ModuleEnv>();
  routes.get("/who", (c) => c.json({ householdId: c.get("session").householdId, scope: c.get("db").householdId }));
  const authRoutes = new Hono<AppEnv>();
  authRoutes.get("/me", (c) => c.json({ userId: c.get("session").userId, sessionId: c.get("session").sessionId }));
  return createApp({ modules: [{ id: "t", routes }], resolveSession, authRoutes });
}

function get(app: Hono<AppEnv>, path: string, cookie?: string, e: object = env) {
  const headers = ipHeaders(cookie === undefined ? {} : { Cookie: cookie });
  return Promise.resolve(app.request("http://localhost" + path, { headers }, e));
}

async function login(householdId: string | null = null, now = Date.now()) {
  const userId = await seedUser(householdId);
  const { token, sessionId } = await createSession(env.DB, userId, { now, userAgent: undefined, elevated: true });
  return { userId, token, sessionId, cookie: `__Host-session=${token}` };
}

function spyDb(counter: { n: number }): D1Database {
  return new Proxy(env.DB, {
    get(t, p) {
      if (p === "prepare") {
        return (q: string) => {
          counter.n++;
          return t.prepare(q);
        };
      }
      const v = Reflect.get(t, p) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

describe("session resolution", () => {
  it("valid cookie resolves session", async () => {
    const { userId, cookie, sessionId } = await login();
    const res = await get(build(), "/api/auth/me", cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId, sessionId });
  });

  it("malformed cookie is rejected without db read", async () => {
    const counter = { n: 0 };
    const e = { ...env, DB: spyDb(counter) };
    for (const cookie of [undefined, "__Host-session=short", `__Host-session=${"!".repeat(43)}`, "session=" + "a".repeat(43)]) {
      const res = await get(build(), "/api/auth/me", cookie, e);
      expect(res.status).toBe(401);
    }
    expect(counter.n).toBe(0);
  });

  it("expired session returns 401", async () => {
    const { cookie } = await login(null, Date.now() - 31 * DAY);
    expect((await get(build(), "/api/auth/me", cookie)).status).toBe(401);
  });

  it("revoked session returns 401", async () => {
    const { cookie, userId, sessionId } = await login();
    expect((await get(build(), "/api/auth/me", cookie)).status).toBe(200);
    expect(await revokeSession(env.DB, userId, sessionId)).toBe(true);
    expect(await revokeSession(env.DB, userId, sessionId)).toBe(false);
    expect((await get(build(), "/api/auth/me", cookie)).status).toBe(401);
  });

  it("revokeSession cannot revoke another user's session", async () => {
    const a = await login();
    const b = await login();
    expect(await revokeSession(env.DB, b.userId, a.sessionId)).toBe(false);
    expect((await get(build(), "/api/auth/me", a.cookie)).status).toBe(200);
  });

  it("revokeAllSessions keeps the excepted session", async () => {
    const a = await login();
    const second = await createSession(env.DB, a.userId, { now: Date.now(), elevated: false });
    await revokeAllSessions(env.DB, a.userId, a.sessionId);
    expect((await get(build(), "/api/auth/me", a.cookie)).status).toBe(200);
    expect((await get(build(), "/api/auth/me", `__Host-session=${second.token}`)).status).toBe(401);
    await revokeAllSessions(env.DB, a.userId);
    expect((await get(build(), "/api/auth/me", a.cookie)).status).toBe(401);
  });

  it("stores only the token hash and a coarse device label", async () => {
    const userId = await seedUser();
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1";
    const { token, sessionId } = await createSession(env.DB, userId, { now: Date.now(), userAgent: ua, elevated: false });
    const row = await env.DB.prepare("SELECT token_hash, device_label, elevated_until FROM sessions WHERE id = ?")
      .bind(sessionId)
      .first<{ token_hash: string; device_label: string; elevated_until: number | null }>();
    expect(row?.token_hash).not.toBe(token);
    expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.device_label).toBe("iPhone · Safari");
    expect(row?.elevated_until).toBeNull();
  });

  it("elevatedUntil comes from the row", async () => {
    const { token, sessionId } = await login();
    await setElevated(env.DB, sessionId, 12345);
    const app = new Hono<AppEnv>();
    let seen: Session | null = null;
    app.get("/x", async (c) => {
      seen = await resolveSession(c);
      return c.body(null, 204);
    });
    await app.request("/x", { headers: { Cookie: `__Host-session=${token}` } }, env);
    expect((seen as Session | null)?.elevatedUntil).toBe(12345);
  });

  it("extends expiry at most once per day", async () => {
    const t0 = Date.now() - 2 * DAY;
    const { cookie, sessionId } = await login(null, t0);
    const read = () =>
      env.DB.prepare("SELECT expires_at, last_seen_day FROM sessions WHERE id = ?")
        .bind(sessionId)
        .first<{ expires_at: number; last_seen_day: number }>();
    const before = await read();
    expect(before?.last_seen_day).toBe(Math.floor(t0 / DAY));

    // Counting UPDATEs: first request today updates, second does not.
    const counter = { n: 0 };
    const e = { ...env, DB: spyDb(counter) };
    const first = await get(build(), "/api/auth/me", cookie, e);
    expect(counter.n).toBe(2); // 1 read + 1 update
    const reissued = first.headers.get("Set-Cookie") ?? "";
    expect(reissued).toContain("__Host-session=" + cookie.split("=")[1]);
    expect(reissued).toContain("Max-Age=2592000");
    const after1 = await read();
    expect(after1?.last_seen_day).toBe(Math.floor(Date.now() / DAY));
    expect(after1?.expires_at).toBeGreaterThan(before!.expires_at);

    counter.n = 0;
    const second = await get(build(), "/api/auth/me", cookie, e);
    expect(second.headers.get("Set-Cookie")).toBeNull();
    expect(counter.n).toBe(1); // read only
    expect((await read())?.expires_at).toBe(after1?.expires_at);

    // next day: update again
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + DAY });
    try {
      counter.n = 0;
      await get(build(), "/api/auth/me", cookie, e);
      expect(counter.n).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("cookie", () => {
  it("has the required attributes", async () => {
    const app = new Hono<AppEnv>();
    app.get("/set", (c) => {
      setSessionCookie(c, "t".repeat(43));
      return c.body(null, 204);
    });
    app.get("/clear", (c) => {
      clearSessionCookie(c);
      return c.body(null, 204);
    });
    const set = (await app.request("/set")).headers.get("Set-Cookie") ?? "";
    expect(set).toMatch(/^__Host-session=t{43};/);
    for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=2592000"]) {
      expect(set).toContain(part);
    }
    expect(set).not.toMatch(/Domain/i);
    const cleared = (await app.request("/clear")).headers.get("Set-Cookie") ?? "";
    for (const part of ["__Host-session=;", "HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=0"]) {
      expect(cleared).toContain(part);
    }
    expect(cleared).not.toMatch(/Domain/i);
  });
});

describe("cookie ordering", () => {
  it("a later clear comes after a re-issued cookie in the same response", async () => {
    const { cookie } = await login(null, Date.now() - 2 * DAY);
    const app = new Hono<AppEnv>();
    app.get("/logout", async (c) => {
      await resolveSession(c);
      clearSessionCookie(c);
      return c.body(null, 204);
    });
    const res = await app.request("/logout", { headers: { Cookie: cookie } }, env);
    const all = res.headers.getSetCookie();
    expect(all).toHaveLength(2);
    expect(all[0]).toContain("Max-Age=2592000");
    expect(all[1]).toContain("Max-Age=0");
  });
});

describe("household guard", () => {
  it("module route without household returns 403 no_household", async () => {
    const { cookie } = await login(null);
    const res = await get(build(), "/api/t/who", cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "no_household" });
  });

  it("module route with household works", async () => {
    const h = await seedHousehold();
    const { cookie } = await login(h);
    const res = await get(build(), "/api/t/who", cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ householdId: h, scope: h });
  });

  it("module session type guarantees a household", () => {
    expectTypeOf<ModuleEnv["Variables"]["session"]>().toEqualTypeOf<HouseholdSession>();
    expectTypeOf<HouseholdSession["householdId"]>().toEqualTypeOf<string>();
    expectTypeOf<HouseholdSession["role"]>().toEqualTypeOf<"founder" | "member">();
    expectTypeOf<Session["householdId"]>().toEqualTypeOf<string | null>();
  });
});

describe("rate limit order", () => {
  it("RL_ANON runs before auth (429 without D1 access)", async () => {
    const counter = { n: 0 };
    const deny = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    const e = { ...env, DB: spyDb(counter), RL_ANON: deny };
    const { cookie } = await login();
    counter.n = 0;
    const res = await get(build(), "/api/auth/me", cookie, e);
    expect(res.status).toBe(429);
    expect(counter.n).toBe(0);
  });

  it("RL_SESSION is keyed by session id, skipped for anonymous", async () => {
    const keys: string[] = [];
    const spy = { limit: async (o: { key: string }) => (keys.push(o.key), { success: true }) } as unknown as RateLimit;
    const e = { ...env, RL_SESSION: spy };
    const { cookie, sessionId } = await login();
    await get(build(), "/api/auth/me", cookie, e);
    await get(build(), "/api/health", undefined, e);
    expect(keys).toEqual([sessionId]);
  });

  it("RL_SESSION rejection yields 429", async () => {
    const deny = { limit: async () => ({ success: false }) } as unknown as RateLimit;
    const { cookie } = await login();
    expect((await get(build(), "/api/auth/me", cookie, { ...env, RL_SESSION: deny })).status).toBe(429);
  });
});

describe("deviceLabel", () => {
  const cases: [string, string][] = [
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1", "iPhone · Safari"],
    ["Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1", "iPad · Safari"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1", "iPhone · Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36", "Windows · Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.2478.67", "Windows · Edge"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15", "Mac · Safari"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0", "Linux · Firefox"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.82 Mobile Safari/537.36", "Android · Chrome"],
  ];
  it.each(cases)("%s", (ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
    expect(label).not.toMatch(/\d/);
  });
  it("falls back", () => {
    expect(deviceLabel(undefined)).toBe("Unbekanntes Gerät");
    expect(deviceLabel("")).toBe("Unbekanntes Gerät");
    expect(deviceLabel("curl/8.0")).toBe("Unbekanntes Gerät");
  });
  it("one known part still gives a label without versions", () => {
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0) Foo/1.0")).toBe("Windows");
  });
});
