import { env } from "cloudflare:workers";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { sha256Hex } from "@/core/auth/crypto";
import { getDb } from "@/core/db/client";
import { authLimits, passkeys, sessions, webauthnChallenges } from "@/core/db/schema";
import { b64url, SoftAuthenticator } from "../../webauthn-authenticator";
import { allow, assertCleanLogs, call, email, loginCookie, PASSWORD, seedAccount, sessionCookie, setup, watchLogs } from "./auth-helpers";

const logs = watchLogs();
afterAll(() => assertCleanLogs(logs()));

const db = () => getDb(env.DB);
type Ctx = ReturnType<typeof setup>;
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const INVALID = '{"error":"invalid_credentials"}';

type RegOpts = { challengeId: string; options: PublicKeyCredentialCreationOptionsJSON };
type AuthOpts = { challengeId: string; options: PublicKeyCredentialRequestOptionsJSON };

async function unelevate(cookieUserId: string): Promise<void> {
  await db().update(sessions).set({ elevatedUntil: null }).where(eq(sessions.userId, cookieUserId));
}

/** Account + elevated session + one registered passkey on `auth`. */
async function withPasskey({ app, deps }: Ctx, auth = new SoftAuthenticator()) {
  const addr = email();
  const userId = await seedAccount(addr);
  const cookie = await loginCookie(app, deps, addr);
  const opt = await (await call(app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
  const response = await auth.register(opt.options);
  const res = await call(app, "POST", "passkey/register/verify", {
    cookie,
    body: { challengeId: opt.challengeId, response },
    userAgent: IPHONE_UA,
  });
  expect(res.status).toBe(201);
  return { addr, userId, cookie, auth };
}

async function loginOptions(app: Ctx["app"]): Promise<AuthOpts> {
  const res = await call(app, "POST", "passkey/login/options");
  expect(res.status).toBe(200);
  return res.json<AuthOpts>();
}

describe("passkey registration", () => {
  it("register passkey requires elevation", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    await unelevate(userId);
    const res = await call(ctx.app, "POST", "passkey/register/options", { cookie });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "elevation_required" });
    const verify = await call(ctx.app, "POST", "passkey/register/verify", {
      cookie,
      body: { challengeId: crypto.randomUUID(), response: {} },
    });
    expect(verify.status).toBe(403);
    // Elevation in the past counts as not elevated.
    await db().update(sessions).set({ elevatedUntil: Date.now() - 1 }).where(eq(sessions.userId, userId));
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie })).status).toBe(403);
  });

  it("register without session → 401", async () => {
    const { app } = setup();
    expect((await call(app, "POST", "passkey/register/options")).status).toBe(401);
  });

  it("registration options: resident key + UV required, attestation none, rp localhost, stable user id", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    const res = await call(ctx.app, "POST", "passkey/register/options", { cookie });
    expect(res.status).toBe(200);
    const { challengeId, options } = await res.json<RegOpts>();
    expect(challengeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(options.rp).toEqual({ id: "localhost", name: "Homebase" });
    expect(options.user.name).toBe(addr);
    expect(options.user.id).toBe(b64url(new TextEncoder().encode(userId)));
    expect(options.authenticatorSelection?.residentKey).toBe("required");
    expect(options.authenticatorSelection?.userVerification).toBe("required");
    expect(options.attestation).toBe("none");
    expect(options.excludeCredentials).toEqual([]);
  });

  it("register stores the passkey with device label and sends passkey_added notice", async () => {
    const ctx = setup();
    const { addr, userId } = await withPasskey(ctx);
    const [pk] = await db().select().from(passkeys).where(eq(passkeys.userId, userId));
    expect(pk?.deviceLabel).toBe("iPhone · Safari");
    expect(pk?.counter).toBe(0);
    expect(JSON.parse(pk?.transports ?? "null")).toEqual(["internal", "hybrid"]);
    expect(pk?.lastUsedAt).toBeNull();
    const notice = ctx.deps.mailer.sent.at(-1);
    expect(notice?.to).toBe(addr);
    expect(notice?.subject).toBe("Neuer Passkey bei Homebase");
    expect(notice?.text).toContain("iPhone · Safari");
    // Challenge consumed.
    expect(await db().select().from(webauthnChallenges).where(eq(webauthnChallenges.userId, userId))).toHaveLength(0);
  });

  it("login options: no allowCredentials, UV required, rpId localhost, challenge stored for 5 min", async () => {
    const ctx = setup();
    const { challengeId, options } = await loginOptions(ctx.app);
    expect(options.allowCredentials ?? []).toEqual([]);
    expect(options.userVerification).toBe("required");
    expect(options.rpId).toBe("localhost");
    const [row] = await db().select().from(webauthnChallenges).where(eq(webauthnChallenges.id, challengeId));
    expect(row?.purpose).toBe("login");
    expect(row?.userId).toBeNull();
    expect(row?.challenge).toBe(options.challenge);
    expect(row?.expiresAt).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
    expect(row?.expiresAt).toBeGreaterThan(Date.now() + 4 * 60_000);
  });
});

describe("passkey login", () => {
  it("full register + login with passkey → cookie, me 200, elevated, counter updated, no notice mail", async () => {
    const ctx = setup();
    const { userId, auth } = await withPasskey(ctx);
    const mailsBefore = ctx.deps.mailer.sent.length;
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response }, userAgent: IPHONE_UA });
    expect(res.status).toBe(200);
    const body = await res.json<{ user: { id: string } }>();
    expect(body.user.id).toBe(userId);
    const cookie = sessionCookie(res);
    expect(cookie).toBeDefined();
    expect((await call(ctx.app, "GET", "me", { cookie })).status).toBe(200);
    const all = await db().select().from(sessions).where(eq(sessions.userId, userId));
    const newest = all.sort((a, b) => b.createdAt - a.createdAt)[0];
    expect(newest?.elevatedUntil).toBeGreaterThan(Date.now() + 9 * 60_000);
    const [pk] = await db().select().from(passkeys).where(eq(passkeys.userId, userId));
    expect(pk?.counter).toBe(1);
    expect(pk?.lastUsedAt).toBeGreaterThan(Date.now() - 60_000);
    expect(ctx.deps.mailer.sent.length).toBe(mailsBefore);
    // Challenge row consumed.
    expect(await db().select().from(webauthnChallenges).where(eq(webauthnChallenges.id, challengeId))).toHaveLength(0);
  });

  it("passkey login works while password login is locked and clears the failures", async () => {
    const ctx = setup();
    const { addr, userId, auth } = await withPasskey(ctx);
    for (let i = 0; i < 5; i++) {
      await call(ctx.app, "POST", "login/password", { body: { email: addr, password: "wrong password 123", turnstileToken: "t" } });
    }
    const [lock] = await db().select().from(authLimits).where(eq(authLimits.key, `login:${userId}`));
    expect(lock?.lockedUntil).toBeGreaterThan(Date.now());
    const { challengeId, options } = await loginOptions(ctx.app);
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response: await auth.authenticate(options) } });
    expect(res.status).toBe(200);
    expect(await db().select().from(authLimits).where(eq(authLimits.key, `login:${userId}`))).toHaveLength(0);
    expect((await call(ctx.app, "POST", "login/password", { body: { email: addr, password: PASSWORD, turnstileToken: "t" } })).status).toBe(202);
  });

  it("challenge cannot be reused", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    expect((await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } })).status).toBe(200);
    const again = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(again.status).toBe(401);
    expect(await again.text()).toBe(INVALID);
    expect(sessionCookie(again)).toBeUndefined();
  });

  it("failed verify still consumes the challenge", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const bad = await auth.authenticate(options, { uv: false });
    expect((await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response: bad } })).status).toBe(401);
    const good = await auth.authenticate(options);
    expect((await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response: good } })).status).toBe(401);
  });

  it("challenge expires after 5 minutes", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    ctx.deps.offset = 5 * 60_000 + 1_000;
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe(INVALID);
  });

  it("challenge still valid shortly before 5 minutes", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    ctx.deps.offset = 4 * 60_000 + 50_000;
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response: await auth.authenticate(options) } });
    expect(res.status).toBe(200);
  });

  it("wrong origin rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options, { origin: "https://evil.example" });
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe(INVALID);
  });

  it("wrong rpId rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options, { rpId: "evil.example" });
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(await res.text()).toBe(INVALID);
  });

  it("unknown credential returns 401 (same body as wrong password)", async () => {
    const ctx = setup();
    const stranger = new SoftAuthenticator();
    // A credential the server never saw (registered against nothing).
    await stranger.register({
      rp: { id: "localhost", name: "Homebase" },
      user: { id: b64url(new TextEncoder().encode("nobody")), name: "x", displayName: "x" },
      challenge: "AAAA",
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    });
    const { challengeId, options } = await loginOptions(ctx.app);
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response: await stranger.authenticate(options) } });
    expect(res.status).toBe(401);
    const pw = await call(ctx.app, "POST", "login/password", { body: { email: email("ghost"), password: PASSWORD, turnstileToken: "t" } });
    expect(await res.text()).toBe(await pw.text());
  });

  it("malformed challengeId or response → 401 invalid_credentials", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId: "not-a-uuid", response } });
    expect(await res.text()).toBe(INVALID);
  });

  it("user verification missing rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const res = await call(ctx.app, "POST", "passkey/login/verify", {
      body: { challengeId, response: await auth.authenticate(options, { uv: false }) },
    });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe(INVALID);
  });

  it("tampered signature rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    const other = await auth.authenticate({ ...options, challenge: "BBBB" });
    response.response.signature = other.response.signature;
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(await res.text()).toBe(INVALID);
  });

  it("userHandle of another account rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    const { challengeId, options } = await loginOptions(ctx.app);
    const response = await auth.authenticate(options);
    response.response.userHandle = b64url(new TextEncoder().encode(crypto.randomUUID()));
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId, response } });
    expect(await res.text()).toBe(INVALID);
  });

  it("counter regression rejected", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx);
    let o = await loginOptions(ctx.app);
    const first = await auth.authenticate(o.options, { counter: 5 });
    expect((await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId: o.challengeId, response: first } })).status).toBe(200);
    o = await loginOptions(ctx.app);
    const replayed = await auth.authenticate(o.options, { counter: 5 });
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId: o.challengeId, response: replayed } });
    expect(await res.text()).toBe(INVALID);
  });

  it("synced passkeys reporting counter 0 keep working", async () => {
    const ctx = setup();
    const { auth } = await withPasskey(ctx, new SoftAuthenticator("zero"));
    for (let i = 0; i < 2; i++) {
      const o = await loginOptions(ctx.app);
      const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId: o.challengeId, response: await auth.authenticate(o.options) } });
      expect(res.status).toBe(200);
    }
  });

  it("registration challenge cannot be used for login", async () => {
    const ctx = setup();
    const { cookie, auth } = await withPasskey(ctx);
    const reg = await (await call(ctx.app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
    const response = await auth.authenticate({ challenge: reg.options.challenge, rpId: "localhost" });
    const res = await call(ctx.app, "POST", "passkey/login/verify", { body: { challengeId: reg.challengeId, response } });
    expect(await res.text()).toBe(INVALID);
  });
});

describe("passkey registration verify", () => {
  it("registration without UV rejected, nothing stored", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    const opt = await (await call(ctx.app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
    const response = await new SoftAuthenticator().register(opt.options, { uv: false });
    const res = await call(ctx.app, "POST", "passkey/register/verify", { cookie, body: { challengeId: opt.challengeId, response } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "passkey_rejected" });
    expect(await db().select().from(passkeys).where(eq(passkeys.userId, userId))).toHaveLength(0);
  });

  it("registration with wrong origin rejected", async () => {
    const ctx = setup();
    const addr = email();
    await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    const opt = await (await call(ctx.app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
    const response = await new SoftAuthenticator().register(opt.options, { origin: "https://evil.example" });
    const res = await call(ctx.app, "POST", "passkey/register/verify", { cookie, body: { challengeId: opt.challengeId, response } });
    expect(res.status).toBe(400);
  });

  it("register challenge of another user cannot be used", async () => {
    const ctx = setup();
    const a = email();
    const b = email();
    await seedAccount(a);
    await seedAccount(b);
    const cookieA = await loginCookie(ctx.app, ctx.deps, a);
    const cookieB = await loginCookie(ctx.app, ctx.deps, b);
    const opt = await (await call(ctx.app, "POST", "passkey/register/options", { cookie: cookieA })).json<RegOpts>();
    const response = await new SoftAuthenticator().register(opt.options);
    const res = await call(ctx.app, "POST", "passkey/register/verify", { cookie: cookieB, body: { challengeId: opt.challengeId, response } });
    expect(res.status).toBe(400);
  });

  it("existing passkeys are excluded on the next registration", async () => {
    const ctx = setup();
    const { cookie, auth } = await withPasskey(ctx);
    const opt = await (await call(ctx.app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
    expect(opt.options.excludeCredentials?.map((c) => c.id)).toEqual([auth.credentials[0]?.id]);
  });
});

describe("elevation", () => {
  it("elevate via mail code", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    await unelevate(userId);
    const start = await call(ctx.app, "POST", "elevate/start", { cookie });
    expect(start.status).toBe(202);
    const { flowId } = await start.json<{ flowId: string }>();
    const mail = ctx.deps.mailer.sent.at(-1);
    expect(mail?.to).toBe(addr);
    expect(mail?.subject).toBe("Homebase: Sicherheitsbestätigung");
    const code = ctx.deps.mailer.lastCode(addr) ?? "";
    const wrong = code === "000000" ? "111111" : "000000";
    const bad = await call(ctx.app, "POST", "elevate/verify", { cookie, body: { flowId, code: wrong } });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "invalid_code" });
    const res = await call(ctx.app, "POST", "elevate/verify", { cookie, body: { flowId, code } });
    expect(res.status).toBe(204);
    const [s] = await db().select().from(sessions).where(eq(sessions.userId, userId));
    expect(s?.elevatedUntil).toBeGreaterThan(Date.now() + 9 * 60_000);
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie })).status).toBe(200);
    // Single use.
    expect((await call(ctx.app, "POST", "elevate/verify", { cookie, body: { flowId, code } })).status).toBe(400);
  });

  it("elevate/start at the per-address mail limit answers 429 mail_limit without a mail", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    await unelevate(userId);
    await db()
      .insert(authLimits)
      .values({ key: `mail:${await sha256Hex(addr)}`, count: 3, windowStart: Date.now() })
      .onConflictDoUpdate({ target: authLimits.key, set: { count: 3, windowStart: Date.now() } });
    const sent = ctx.deps.mailer.sent.length;
    const res = await call(ctx.app, "POST", "elevate/start", { cookie });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "mail_limit" });
    expect(ctx.deps.mailer.sent).toHaveLength(sent);
  });

  it("elevate flow of another account cannot be used", async () => {
    const ctx = setup();
    const a = email();
    const b = email();
    await seedAccount(a);
    const userB = await seedAccount(b);
    const cookieA = await loginCookie(ctx.app, ctx.deps, a);
    const cookieB = await loginCookie(ctx.app, ctx.deps, b);
    await unelevate(userB);
    const { flowId } = await (await call(ctx.app, "POST", "elevate/start", { cookie: cookieA })).json<{ flowId: string }>();
    const code = ctx.deps.mailer.lastCode(a);
    const res = await call(ctx.app, "POST", "elevate/verify", { cookie: cookieB, body: { flowId, code } });
    expect(res.status).toBe(400);
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie: cookieB })).status).toBe(403);
  });

  it("login code cannot elevate", async () => {
    const ctx = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    await unelevate(userId);
    const start = await call(ctx.app, "POST", "login/password", { body: { email: addr, password: PASSWORD, turnstileToken: "t" } });
    const { flowId } = await start.json<{ flowId: string }>();
    const res = await call(ctx.app, "POST", "elevate/verify", { cookie, body: { flowId, code: ctx.deps.mailer.lastCode(addr) } });
    expect(res.status).toBe(400);
  });

  it("elevate routes require a session", async () => {
    const { app } = setup();
    expect((await call(app, "POST", "elevate/start")).status).toBe(401);
    expect((await call(app, "POST", "elevate/verify", { body: { flowId: "x", code: "123456" } })).status).toBe(401);
    expect((await call(app, "POST", "elevate/passkey/options")).status).toBe(401);
  });

  it("elevate via passkey", async () => {
    const ctx = setup();
    const { userId, cookie, auth } = await withPasskey(ctx);
    await unelevate(userId);
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie })).status).toBe(403);
    const o = await (await call(ctx.app, "POST", "elevate/passkey/options", { cookie })).json<AuthOpts>();
    expect(o.options.allowCredentials?.map((c) => c.id)).toEqual([auth.credentials[0]?.id]);
    expect(o.options.userVerification).toBe("required");
    const res = await call(ctx.app, "POST", "elevate/passkey/verify", {
      cookie,
      body: { challengeId: o.challengeId, response: await auth.authenticate(o.options) },
    });
    expect(res.status).toBe(204);
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie })).status).toBe(200);
    const [pk] = await db().select().from(passkeys).where(eq(passkeys.userId, userId));
    expect(pk?.counter).toBe(1);
  });

  it("elevate via passkey of another account rejected", async () => {
    const ctx = setup();
    const owner = await withPasskey(ctx);
    const other = await withPasskey(ctx);
    await unelevate(other.userId);
    const o = await (await call(ctx.app, "POST", "elevate/passkey/options", { cookie: other.cookie })).json<AuthOpts>();
    const response = await owner.auth.authenticate({ ...o.options, allowCredentials: [] });
    const res = await call(ctx.app, "POST", "elevate/passkey/verify", { cookie: other.cookie, body: { challengeId: o.challengeId, response } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "passkey_rejected" });
    expect((await call(ctx.app, "POST", "passkey/register/options", { cookie: other.cookie })).status).toBe(403);
  });

  it("login challenge cannot be used to elevate", async () => {
    const ctx = setup();
    const { userId, cookie, auth } = await withPasskey(ctx);
    await unelevate(userId);
    const o = await loginOptions(ctx.app);
    const res = await call(ctx.app, "POST", "elevate/passkey/verify", {
      cookie,
      body: { challengeId: o.challengeId, response: await auth.authenticate(o.options) },
    });
    expect(res.status).toBe(400);
  });

  it("elevate via passkey without any passkey → 400 no_passkey", async () => {
    const ctx = setup();
    const addr = email();
    await seedAccount(addr);
    const cookie = await loginCookie(ctx.app, ctx.deps, addr);
    const res = await call(ctx.app, "POST", "elevate/passkey/options", { cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "no_passkey" });
  });
});

describe("notice mails have their own quota", () => {
  it("register → passkey added → password login (code + notice) → forgot still sends a link", async () => {
    const { app, deps } = setup();
    const addr = email("first-hour");
    await allow(addr);
    const start = await call(app, "POST", "register/start", { body: { email: addr, password: PASSWORD, turnstileToken: "t" } });
    const { flowId } = await start.json<{ flowId: string }>();
    const v = await call(app, "POST", "register/verify", { body: { flowId, code: deps.mailer.lastCode(addr) } });
    const cookie = sessionCookie(v)!;
    const opt = await (await call(app, "POST", "passkey/register/options", { cookie })).json<RegOpts>();
    const response = await new SoftAuthenticator().register(opt.options);
    expect((await call(app, "POST", "passkey/register/verify", { cookie, body: { challengeId: opt.challengeId, response } })).status).toBe(201);
    await loginCookie(app, deps, addr);
    // register code, passkey_added notice, login code, password_login notice
    expect(deps.mailer.sent.map((m) => m.subject)).toHaveLength(4);
    expect((await call(app, "POST", "password/forgot", { body: { email: addr, turnstileToken: "t" } })).status).toBe(202);
    expect(deps.mailer.sent).toHaveLength(5);
    expect(deps.mailer.lastLink(addr)).toContain("/reset#token=");
  });

  it("notices beyond 10 per hour are skipped while code mails still go out", async () => {
    const { app, deps } = setup();
    const addr = email("noisy");
    const userId = await seedAccount(addr);
    await db().insert(authLimits).values({ key: `notice:${await sha256Hex(addr)}`, count: 10, windowStart: Date.now() });
    const cookie = await loginCookie(app, deps, addr);
    expect(cookie).toBeDefined();
    // Only the login code went out; the password_login notice was skipped.
    expect(deps.mailer.sent).toHaveLength(1);
    expect(deps.mailer.lastCode(addr)).toMatch(/^\d{6}$/);
    expect(userId).toBeTruthy();
  });
});
