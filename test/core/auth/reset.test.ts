import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { sha256Hex, verifyPassword } from "@/core/auth/crypto";
import { createSession } from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import { authLimits, passwordResets, sessions, users } from "@/core/db/schema";
import { assertCleanLogs, call, email, PASSWORD, seedAccount, setup, watchLogs } from "./auth-helpers";

const logs = watchLogs();
afterAll(() => assertCleanLogs(logs()));

const db = () => getDb(env.DB);
const NEW_PW = "another long passphrase 42";
type App = ReturnType<typeof setup>["app"];
type Deps = ReturnType<typeof setup>["deps"];

const forgot = (app: App, addr: string) => call(app, "POST", "password/forgot", { body: { email: addr, turnstileToken: "tok" } });
const reset = (app: App, token: string, password = NEW_PW) => call(app, "POST", "password/reset", { body: { token, password } });

function tokenFromMail(deps: Deps, addr: string): string {
  const mail = deps.mailer.sent.filter((m) => m.to === addr.toLowerCase()).at(-1);
  const m = /\/reset#token=([A-Za-z0-9_-]{43})/.exec(mail?.text ?? "");
  if (!m?.[1]) throw new Error("no reset link");
  return m[1];
}

async function requested(addr: string) {
  const ctx = setup();
  const id = await seedAccount(addr);
  const res = await forgot(ctx.app, addr);
  expect(res.status).toBe(202);
  return { ...ctx, id, token: tokenFromMail(ctx.deps, addr) };
}

describe("password/forgot", () => {
  it("unknown email 202 no mail, no D1 row", async () => {
    const { app, deps } = setup();
    const res = await forgot(app, email("ghost"));
    expect(res.status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(0);
    const bad = await forgot(app, "not-an-address");
    expect(bad.status).toBe(202);
  });

  it("known email 202 + mail with fragment link, same response as unknown", async () => {
    const addr = email("known");
    const { app, deps, id } = await requested(addr);
    expect(deps.mailer.sent).toHaveLength(1);
    expect(deps.mailer.sent[0]?.text).toContain("http://localhost:5173/reset#token=");
    const rows = await db().select().from(passwordResets).where(eq(passwordResets.userId, id));
    expect(rows).toHaveLength(1);
    const a = await forgot(app, addr);
    const b = await forgot(app, email("ghost"));
    expect([a.status, await a.text()]).toEqual([b.status, await b.text()]);
  });

  it("requires turnstile", async () => {
    const { app, deps } = setup();
    deps.turnstileOk = false;
    const res = await forgot(app, email());
    expect(res.status).toBe(403);
  });

  it("token stored only as hash", async () => {
    const { token, id } = await requested(email("hash"));
    const [row] = await db().select().from(passwordResets).where(eq(passwordResets.userId, id));
    expect(row?.tokenHash).toBe(await sha256Hex(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("a new request invalidates older unused tokens", async () => {
    const addr = email("twice");
    const { app, deps, token: first } = await requested(addr);
    await forgot(app, addr);
    const second = tokenFromMail(deps, addr);
    expect(second).not.toBe(first);
    expect((await reset(app, first)).status).toBe(400);
    expect((await reset(app, second)).status).toBe(204);
  });

  it("global limit answers 503 for known and unknown alike", async () => {
    const { app, deps } = setup();
    deps.offset = 600 * 86_400_000;
    const day = new Date(deps.now()).toISOString().slice(0, 10);
    await db().insert(authLimits).values({ key: `mail:global:${day}`, count: 200, windowStart: deps.now() });
    const known = email();
    await seedAccount(known);
    for (const addr of [known, email("ghost")]) {
      const res = await forgot(app, addr);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "mail_unavailable" });
    }
  });

  it("per-address limit still 202 without a 4th mail", async () => {
    const addr = email("burst");
    const { app, deps } = await requested(addr);
    await forgot(app, addr);
    await forgot(app, addr);
    expect(deps.mailer.sent).toHaveLength(3);
    const res = await forgot(app, addr);
    expect(res.status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(3);
  });
});

describe("password/reset", () => {
  it("reset token single use", async () => {
    const { app, token } = await requested(email("once"));
    expect((await reset(app, token)).status).toBe(204);
    const again = await reset(app, token, "yet another passphrase 77");
    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "invalid_token" });
  });

  it("expires after 30 minutes", async () => {
    const { app, deps, token } = await requested(email("late"));
    deps.offset = 31 * 60_000;
    const res = await reset(app, token);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_token" });
  });

  it("malformed and unknown tokens give the same invalid_token", async () => {
    const { app } = setup();
    for (const t of ["x", "A".repeat(43)]) {
      const res = await reset(app, t, "short");
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_token" });
    }
  });

  it("reset revokes all sessions and clears the login lock", async () => {
    const addr = email("sess");
    const { app, id, token } = await requested(addr);
    const s1 = await createSession(env.DB, id, { now: Date.now(), elevated: false });
    const s2 = await createSession(env.DB, id, { now: Date.now(), elevated: false });
    const meOf = (t: string) => call(app, "GET", "me", { cookie: `__Host-session=${t}` });
    expect((await meOf(s1.token)).status).toBe(200);
    await db().insert(authLimits).values({ key: `login:${id}`, count: 5, windowStart: Date.now(), lockedUntil: Date.now() + 60_000 });
    expect((await reset(app, token)).status).toBe(204);
    expect((await meOf(s1.token)).status).toBe(401);
    expect((await meOf(s2.token)).status).toBe(401);
    expect(await db().select().from(sessions).where(eq(sessions.userId, id))).toHaveLength(0);
    expect(await db().select().from(authLimits).where(eq(authLimits.key, `login:${id}`))).toHaveLength(0);
  });

  it("new password works, old does not; notice mail sent; no session created", async () => {
    const addr = email("pw");
    const { app, deps, id, token } = await requested(addr);
    const res = await reset(app, token);
    expect(res.status).toBe(204);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    const [u] = await db().select().from(users).where(eq(users.id, id));
    expect((await verifyPassword(NEW_PW, u?.passwordHash ?? null, env.PASSWORD_PEPPER)).ok).toBe(true);
    expect((await verifyPassword(PASSWORD, u?.passwordHash ?? null, env.PASSWORD_PEPPER)).ok).toBe(false);
    expect(deps.mailer.sent.at(-1)?.subject).toBe("Dein Homebase-Passwort wurde zurückgesetzt");
  });

  it("pwned or short password rejected without burning the token", async () => {
    const { app, deps, token } = await requested(email("weak"));
    deps.pwned = true;
    const pwned = await reset(app, token);
    expect(pwned.status).toBe(400);
    expect(await pwned.json()).toEqual({ error: "password_pwned" });
    deps.pwned = false;
    expect(await (await reset(app, token, "short")).json()).toEqual({ error: "password_too_short" });
    expect((await reset(app, token)).status).toBe(204);
  });

  it("HIBP unavailable still accepts", async () => {
    const { app, deps, token } = await requested(email("hibp"));
    deps.pwned = null;
    expect((await reset(app, token)).status).toBe(204);
  });
  it("password change, session revocation and lock clearing are one transaction", async () => {
    const addr = email("atomic");
    const { app, id, token } = await requested(addr);
    const s1 = await createSession(env.DB, id, { now: Date.now(), elevated: false });
    await db().insert(authLimits).values({ key: `login:${id}`, count: 5, windowStart: Date.now(), lockedUntil: Date.now() + 60_000 });
    // Make the last statement (clearing the login lock) fail inside D1.
    await env.DB.prepare(
      `CREATE TRIGGER fail_clear_${id.replaceAll("-", "")} BEFORE DELETE ON auth_limits WHEN OLD.key = 'login:${id}' BEGIN SELECT RAISE(ABORT, 'boom'); END`,
    ).run();
    try {
      expect((await reset(app, token)).status).toBe(500);
    } finally {
      await env.DB.prepare(`DROP TRIGGER fail_clear_${id.replaceAll("-", "")}`).run();
    }
    const [u] = await db().select().from(users).where(eq(users.id, id));
    expect((await verifyPassword(PASSWORD, u?.passwordHash ?? null, env.PASSWORD_PEPPER)).ok).toBe(true);
    expect((await call(app, "GET", "me", { cookie: `__Host-session=${s1.token}` })).status).toBe(200);
    expect(await db().select().from(authLimits).where(eq(authLimits.key, `login:${id}`))).toHaveLength(1);
  });
});
