import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/core/db/client";
import { authLimits, sessions, users } from "@/core/db/schema";
import { allow, assertCleanLogs, call, email, loginCookie, PASSWORD, seedAccount, sessionCookie, setup, watchLogs } from "./auth-helpers";

const logs = watchLogs();
afterAll(() => assertCleanLogs(logs()));

const db = () => getDb(env.DB);
type App = ReturnType<typeof setup>["app"];
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const loginPw = (app: App, addr: string, password = PASSWORD) =>
  call(app, "POST", "login/password", { body: { email: addr, password, turnstileToken: "tok" } });

describe("login/password", () => {
  it("correct password → 202 flowId + login code mail", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    const res = await loginPw(app, addr.toUpperCase());
    expect(res.status).toBe(202);
    const body = await res.json<{ flowId: string }>();
    expect(Object.keys(body)).toEqual(["flowId"]);
    expect(deps.mailer.sent[0]?.subject).toBe("Dein Homebase-Anmeldecode");
    expect(deps.mailer.lastCode(addr)).toMatch(/^\d{6}$/);
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("login with wrong password and with unknown email both → 401 invalid_credentials, same body", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    const wrong = await loginPw(app, addr, "wrong password 123");
    const unknown = await loginPw(app, email("ghost"));
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    const a = await wrong.text();
    expect(a).toBe('{"error":"invalid_credentials"}');
    expect(await unknown.text()).toBe(a);
    expect(deps.mailer.sent).toHaveLength(0);
  });

  it("unknown email writes no limit rows", async () => {
    const { app } = setup();
    const before = (await db().select().from(authLimits)).length;
    await loginPw(app, email("ghost"));
    expect((await db().select().from(authLimits)).length).toBe(before);
  });

  it("lockout after 5 failures returns same 401; correct password also 401 while locked", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    for (let i = 0; i < 5; i++) expect((await loginPw(app, addr, "wrong password 123")).status).toBe(401);
    const res = await loginPw(app, addr);
    expect(res.status).toBe(401);
    expect(await res.text()).toBe('{"error":"invalid_credentials"}');
    expect(deps.mailer.sent).toHaveLength(0);
    // After the 1-minute lock the right password works again.
    deps.offset = 61_000;
    expect((await loginPw(app, addr)).status).toBe(202);
  });

  it("turnstile fails → 403 turnstile_failed", async () => {
    const { app, deps } = setup();
    deps.turnstileOk = false;
    const addr = email();
    await seedAccount(addr);
    const res = await loginPw(app, addr);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "turnstile_failed" });
    expect(deps.mailer.sent).toHaveLength(0);
  });

  it("rehashes a password stored with old parameters", async () => {
    const { app } = setup();
    const addr = email();
    // Old-parameter hash: same scheme (PBKDF2 + HMAC pepper wrapper) at 1000 iterations.
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(PASSWORD), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 1000 }, key, 256);
    const hk = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.PASSWORD_PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", hk, bits));
    const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    const old = `v1$1000$${b64(salt)}$${b64(mac)}`;
    await seedAccount(addr, { passwordHash: old });
    expect((await loginPw(app, addr)).status).toBe(202);
    const [u] = await db().select().from(users).where(eq(users.email, addr));
    expect(u?.passwordHash).toMatch(/^v1\$60000\$/);
  });

  it("global limit → 503 mail_unavailable", async () => {
    const { app, deps } = setup();
    deps.offset = 600 * 86_400_000;
    const day = new Date(deps.now()).toISOString().slice(0, 10);
    await db().insert(authLimits).values({ key: `mail:global:${day}`, count: 200, windowStart: deps.now() });
    const addr = email();
    await seedAccount(addr);
    const res = await loginPw(app, addr);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "mail_unavailable" });
  });
});

describe("login/verify", () => {
  it("login/verify sets cookie, session elevated for 10 minutes, sends password_login notice", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    // A previous failure is cleared by the successful login.
    await loginPw(app, addr, "wrong password 123");
    const { flowId } = await (await loginPw(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr);
    const res = await call(app, "POST", "login/verify", { body: { flowId, code }, userAgent: IPHONE_UA });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      user: { id: userId, email: addr, isSystemAdmin: false, householdId: null, role: null },
    });
    const cookie = sessionCookie(res);
    expect(cookie).toBeDefined();
    const [s] = await db().select().from(sessions).where(eq(sessions.userId, userId));
    expect(s?.elevatedUntil).toBeGreaterThan(Date.now() + 9 * 60_000);
    expect(s?.elevatedUntil).toBeLessThanOrEqual(Date.now() + 10 * 60_000);
    expect(s?.deviceLabel).toBe("iPhone · Safari");
    const notice = deps.mailer.sent.at(-1);
    expect(notice?.to).toBe(addr);
    expect(notice?.subject).toBe("Neue Anmeldung bei Homebase");
    expect(notice?.text).toContain("iPhone · Safari");
    expect(await db().select().from(authLimits).where(eq(authLimits.key, `login:${userId}`))).toHaveLength(0);
    expect((await call(app, "GET", "me", { cookie })).status).toBe(200);
  });

  it("wrong code → invalid_code; code cannot be used twice", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const { flowId } = await (await loginPw(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr) ?? "";
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await call(app, "POST", "login/verify", { body: { flowId, code: wrong } });
    expect(await bad.json()).toEqual({ error: "invalid_code" });
    expect((await call(app, "POST", "login/verify", { body: { flowId, code } })).status).toBe(200);
    const again = await call(app, "POST", "login/verify", { body: { flowId, code } });
    expect(again.status).toBe(400);
    expect(sessionCookie(again)).toBeUndefined();
    expect(await db().select().from(sessions).where(eq(sessions.userId, userId))).toHaveLength(1);
  });

  it("register flowId rejected at login/verify", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const r = await call(app, "POST", "register/start", { body: { email: addr, password: PASSWORD, turnstileToken: "t" } });
    const { flowId } = await r.json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr);
    const res = await call(app, "POST", "login/verify", { body: { flowId, code } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "flow_expired" });
    // The register flow is untouched and still usable at its own route.
    expect((await call(app, "POST", "register/verify", { body: { flowId, code } })).status).toBe(201);
  });

  it("login flowId rejected at register/verify", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    const { flowId } = await (await loginPw(app, addr)).json<{ flowId: string }>();
    const res = await call(app, "POST", "register/verify", { body: { flowId, code: deps.mailer.lastCode(addr) } });
    expect(await res.json()).toEqual({ error: "invalid_code" });
  });

  it("mail failure still returns 202", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    deps.mailer.failNext = true;
    const before = logs().length;
    expect((await loginPw(app, addr)).status).toBe(202);
    expect(logs().slice(before)).toContain("mail_failed");
  });
});

describe("me, logout, config", () => {
  it("me without session → 401", async () => {
    const { app } = setup();
    expect((await call(app, "GET", "me")).status).toBe(401);
  });

  it("logout deletes session and clears cookie", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const { flowId } = await (await loginPw(app, addr)).json<{ flowId: string }>();
    const v = await call(app, "POST", "login/verify", { body: { flowId, code: deps.mailer.lastCode(addr) } });
    const cookie = sessionCookie(v);
    const res = await call(app, "POST", "logout", { cookie });
    expect(res.status).toBe(204);
    expect(res.headers.get("Set-Cookie")).toMatch(/__Host-session=;.*Max-Age=0/);
    expect(await db().select().from(sessions).where(eq(sessions.userId, userId))).toHaveLength(0);
    expect((await call(app, "GET", "me", { cookie })).status).toBe(401);
  });

  it("logout without session → 401", async () => {
    const { app } = setup();
    expect((await call(app, "POST", "logout")).status).toBe(401);
  });

  it("config is public and returns the turnstile site key", async () => {
    const { app } = setup();
    const res = await call(app, "GET", "config");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ turnstileSiteKey: env.TURNSTILE_SITE_KEY });
  });

  it("RL_LOGIN limits login/password per IP", async () => {
    const { app } = setup();
    const ip = crypto.randomUUID();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await app.request(
        "http://localhost/api/auth/login/password",
        {
          method: "POST",
          headers: { Origin: "http://localhost:5173", "CF-Connecting-IP": ip, "Content-Type": "application/json" },
          body: JSON.stringify({ email: email("ghost"), password: "whatever password", turnstileToken: "t" }),
        },
        env,
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});

describe("RL_LOGIN coverage", () => {
  const rejectingEnv = () => {
    const limited: string[] = [];
    const RL_LOGIN = {
      limit: async () => {
        limited.push("hit");
        return { success: false };
      },
    } as unknown as RateLimit;
    return { env: { ...env, RL_LOGIN }, limited };
  };
  const post = (app: ReturnType<typeof setup>["app"], e: object, path: string, body: unknown, cookie?: string) => {
    const headers: Record<string, string> = {
      Origin: "http://localhost:5173",
      "CF-Connecting-IP": crypto.randomUUID(),
      "Content-Type": "application/json",
    };
    if (cookie) headers["Cookie"] = cookie;
    return app.request(`http://localhost/api/auth/${path}`, { method: "POST", headers, body: JSON.stringify(body) }, e);
  };

  it.each(["login/password", "login/verify", "register/start", "register/verify", "password/forgot", "password/reset"])(
    "%s is limited by RL_LOGIN",
    async (path) => {
      const { app } = setup();
      const { env: e, limited } = rejectingEnv();
      const res = await post(app, e, path, {});
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: "rate_limited" });
      expect(limited).toHaveLength(1);
    },
  );

  it("passkey routes are not limited by RL_LOGIN", async () => {
    const { app, deps } = setup();
    const addr = email("pk");
    await seedAccount(addr);
    const cookie = await loginCookie(app, deps, addr);
    const { env: e, limited } = rejectingEnv();
    expect((await post(app, e, "passkey/login/options", {})).status).toBe(200);
    expect((await post(app, e, "passkey/login/verify", { challengeId: "x", response: {} })).status).toBe(401);
    expect((await post(app, e, "passkey/register/options", {}, cookie)).status).toBe(200);
    expect((await post(app, e, "elevate/passkey/options", {}, cookie)).status).not.toBe(429);
    expect(limited).toHaveLength(0);
  });
});
