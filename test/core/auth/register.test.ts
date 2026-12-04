import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { sha256Hex } from "@/core/auth/crypto";
import { getDb } from "@/core/db/client";
import { authFlows, authLimits, sessions, users } from "@/core/db/schema";
import { allow, assertCleanLogs, call, email, PASSWORD, seedAccount, sessionCookie, setup, watchLogs } from "./auth-helpers";

const logs = watchLogs();
afterAll(() => assertCleanLogs(logs()));

const db = () => getDb(env.DB);
const start = (app: ReturnType<typeof setup>["app"], addr: string, password = PASSWORD) =>
  call(app, "POST", "register/start", { body: { email: addr, password, turnstileToken: "tok" } });

async function flowCount(addr: string): Promise<number> {
  return (await db().select().from(authFlows).where(eq(authFlows.email, addr.toLowerCase()))).length;
}

describe("register/start + register/verify", () => {
  it("whitelisted email registers end to end", async () => {
    const { app, deps } = setup();
    const addr = email("new");
    await allow(addr);
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    const { flowId } = await res.json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr);
    expect(code).toMatch(/^\d{6}$/);
    expect(deps.mailer.sent[0]?.subject).toBe("Dein Homebase-Bestätigungscode");
    // No account before the code is confirmed.
    expect(await db().select().from(users).where(eq(users.email, addr))).toHaveLength(0);

    const v = await call(app, "POST", "register/verify", { body: { flowId, code } });
    expect(v.status).toBe(201);
    const body = await v.json<{ user: { id: string; email: string; householdId: null } }>();
    expect(body.user).toMatchObject({ email: addr, isSystemAdmin: false, householdId: null, role: null });
    const cookie = sessionCookie(v);
    expect(cookie).toBeDefined();
    const [s] = await db().select().from(sessions).where(eq(sessions.userId, body.user.id));
    expect(s?.elevatedUntil).toBeGreaterThan(Date.now() + 9 * 60_000);
    expect(s?.elevatedUntil).toBeLessThanOrEqual(Date.now() + 10 * 60_000);

    const me = await call(app, "GET", "me", { cookie });
    expect(me.status).toBe(200);
    const meBody = await me.json<{ user: Record<string, unknown>; elevatedUntil: number }>();
    expect(meBody.user).toEqual({ id: body.user.id, email: addr, isSystemAdmin: false, householdId: null, role: null });
    expect(meBody.elevatedUntil).toBe(s?.elevatedUntil);
    // Flow is gone (single use).
    expect(await flowCount(addr)).toBe(0);
  });

  it("not whitelisted gets 202 and no mail", async () => {
    const { app, deps } = setup();
    const addr = email("stranger");
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(0);
    expect(await flowCount(addr)).toBe(0);
  });

  it('already registered gets 202 and "alreadyRegistered" mail', async () => {
    const { app, deps } = setup();
    const addr = email("old");
    await allow(addr);
    await seedAccount(addr);
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(1);
    expect(deps.mailer.sent[0]?.subject).toBe("Homebase: Du hast schon ein Konto");
    expect(deps.mailer.sent[0]?.text).toContain("http://localhost:5173/login");
    expect(deps.mailer.lastCode(addr)).toBeUndefined();
  });

  it("responses of the three cases are identical except for the flowId value", async () => {
    const { app } = setup();
    const fresh = email("a");
    await allow(fresh);
    const existing = email("b");
    await allow(existing);
    await seedAccount(existing);
    const outsider = email("c");
    const shapes = [];
    for (const addr of [fresh, existing, outsider]) {
      const res = await start(app, addr);
      const text = await res.text();
      const headers = [...res.headers.entries()].filter(([k]) => k !== "x-request-id" && k !== "date");
      shapes.push({ status: res.status, text: text.replace(/[A-Za-z0-9_-]{43}/, "<id>"), len: text.length, headers });
    }
    expect(shapes[1]).toEqual(shapes[0]);
    expect(shapes[2]).toEqual(shapes[0]);
    expect(shapes[0]?.text).toBe('{"flowId":"<id>"}');
  });

  it("register twice with case variant", async () => {
    const { app, deps } = setup();
    const tag = crypto.randomUUID().slice(0, 8);
    const lower = `anna.${tag}@x.de`;
    await allow(lower);
    const r1 = await start(app, `Anna.${tag}@X.de`);
    const { flowId } = await r1.json<{ flowId: string }>();
    const code = deps.mailer.lastCode(lower);
    expect((await call(app, "POST", "register/verify", { body: { flowId, code } })).status).toBe(201);

    const r2 = await start(app, lower);
    expect(r2.status).toBe(202);
    expect(deps.mailer.sent.at(-1)?.subject).toBe("Homebase: Du hast schon ein Konto");
    expect(await db().select().from(users).where(eq(users.email, lower))).toHaveLength(1);
  });

  it("short password → 400 password_too_short", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const res = await start(app, addr, "elevenchars");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "password_too_short" });
    expect(deps.mailer.sent).toHaveLength(0);
  });

  it("password longer than 256 chars → 400 validation_error", async () => {
    const { app } = setup();
    const res = await start(app, email(), "x".repeat(257));
    expect(res.status).toBe(400);
    expect(await res.json<{ error: string }>()).toMatchObject({ error: "validation_error" });
  });

  it("pwned → 400 password_pwned", async () => {
    const { app, deps } = setup();
    deps.pwned = true;
    const addr = email();
    await allow(addr);
    const res = await start(app, addr);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "password_pwned" });
    expect(deps.mailer.sent).toHaveLength(0);
    expect(await flowCount(addr)).toBe(0);
  });

  it("isPwned null → accepted", async () => {
    const { app, deps } = setup();
    deps.pwned = null;
    const addr = email();
    await allow(addr);
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    expect(deps.mailer.lastCode(addr)).toMatch(/^\d{6}$/);
  });

  it("turnstile fails → 403 turnstile_failed", async () => {
    const { app, deps } = setup();
    deps.turnstileOk = false;
    const addr = email();
    await allow(addr);
    const res = await start(app, addr);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "turnstile_failed" });
    expect(deps.mailer.sent).toHaveLength(0);
    expect(await flowCount(addr)).toBe(0);
  });

  it("wrong code 5 times → invalid_code, also the correct code afterwards", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const { flowId } = await (await start(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr) ?? "";
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 1; i <= 5; i++) {
      const res = await call(app, "POST", "register/verify", { body: { flowId, code: wrong } });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_code" });
    }
    const res = await call(app, "POST", "register/verify", { body: { flowId, code } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_code" });
    expect(await db().select().from(users).where(eq(users.email, addr))).toHaveLength(0);
  });

  it("code cannot be used twice", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const { flowId } = await (await start(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr);
    const first = call(app, "POST", "register/verify", { body: { flowId, code } });
    const second = call(app, "POST", "register/verify", { body: { flowId, code } });
    const statuses = (await Promise.all([first, second])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 400]);
    const third = await call(app, "POST", "register/verify", { body: { flowId, code } });
    expect(third.status).toBe(400);
    const [u] = await db().select().from(users).where(eq(users.email, addr));
    expect(await db().select().from(sessions).where(eq(sessions.userId, u?.id ?? ""))).toHaveLength(1);
  });

  it("code expires after 10 minutes → invalid_code", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const { flowId } = await (await start(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr);
    deps.offset = 10 * 60_000 + 1;
    const res = await call(app, "POST", "register/verify", { body: { flowId, code } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_code" });
  });

  it("decoy flowId and real flowId with wrong code are indistinguishable at register/verify (A-03)", async () => {
    const { app, deps } = setup();
    const real = email("real");
    await allow(real);
    const { flowId: realId } = await (await start(app, real)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(real) ?? "";
    const wrong = code === "000000" ? "111111" : "000000";
    const outsider = email("outsider");
    const { flowId: decoyId } = await (await start(app, outsider)).json<{ flowId: string }>();
    const existing = email("existing");
    await allow(existing);
    await seedAccount(existing);
    const { flowId: decoy2 } = await (await start(app, existing)).json<{ flowId: string }>();
    const answers = [];
    for (const flowId of [realId, decoyId, decoy2]) {
      const res = await call(app, "POST", "register/verify", { body: { flowId, code: wrong } });
      answers.push({ status: res.status, body: await res.text() });
    }
    expect(answers[0]).toEqual({ status: 400, body: '{"error":"invalid_code"}' });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it("unknown or malformed flowId → invalid_code; malformed code → validation_error", async () => {
    const { app } = setup();
    const r1 = await call(app, "POST", "register/verify", { body: { flowId: "a".repeat(43), code: "123456" } });
    expect(await r1.json()).toEqual({ error: "invalid_code" });
    const r2 = await call(app, "POST", "register/verify", { body: { flowId: "short", code: "123456" } });
    expect(await r2.json()).toEqual({ error: "invalid_code" });
    const r3 = await call(app, "POST", "register/verify", { body: { flowId: "a".repeat(43), code: "12345a" } });
    expect(r3.status).toBe(400);
    expect(await r3.json<{ error: string }>()).toMatchObject({ error: "validation_error" });
  });

  it("stores only hashes of flowId and code", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    const { flowId } = await (await start(app, addr)).json<{ flowId: string }>();
    const code = deps.mailer.lastCode(addr) ?? "";
    const [row] = await db().select().from(authFlows).where(eq(authFlows.email, addr));
    expect(row?.idHash).toBe(await sha256Hex(flowId));
    expect(row?.codeHash).toBe(await sha256Hex(code));
    expect(row?.purpose).toBe("register");
    expect(row?.payload).toMatch(/^v1\$60000\$/);
  });

  it("mail quota exceeded still returns 202 (without mail)", async () => {
    const { app, deps } = setup();
    const addr = email();
    await allow(addr);
    for (let i = 0; i < 3; i++) expect((await start(app, addr)).status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(3);
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    expect(Object.keys(await res.json<object>())).toEqual(["flowId"]);
    expect(deps.mailer.sent).toHaveLength(3);
  });

  it("global limit → 503 mail_unavailable for every address (new, registered, not whitelisted)", async () => {
    const { app, deps } = setup();
    deps.offset = 500 * 86_400_000; // own UTC day, so the global counter does not affect other tests
    const day = new Date(deps.now()).toISOString().slice(0, 10);
    await db().insert(authLimits).values({ key: `mail:global:${day}`, count: 200, windowStart: deps.now() });
    const fresh = email();
    await allow(fresh);
    const existing = email();
    await allow(existing);
    await seedAccount(existing);
    for (const addr of [fresh, existing, email("outsider")]) {
      const res = await start(app, addr);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "mail_unavailable" });
    }
    expect(deps.mailer.sent).toHaveLength(0);
    expect(await flowCount(fresh)).toBe(0);
  });

  it("mail failure still returns 202 and logs mail_failed without address", async () => {
    const { app, deps } = setup();
    deps.mailer.failNext = true;
    const addr = email();
    await allow(addr);
    const before = logs().length;
    const res = await start(app, addr);
    expect(res.status).toBe(202);
    const added = logs().slice(before);
    expect(added).toContain("mail_failed");
    expect(added).not.toContain(addr);
  });
});
