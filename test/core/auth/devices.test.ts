import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/core/db/client";
import { sha256Hex } from "@/core/auth/crypto";
import { authLimits, passkeys, sessions } from "@/core/db/schema";
import { assertCleanLogs, call, email, loginCookie, seedAccount, setup, watchLogs } from "./auth-helpers";

const logs = watchLogs();
afterAll(() => assertCleanLogs(logs()));

const db = () => getDb(env.DB);
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const WIN_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

type SessionItem = { id: string; deviceLabel: string; createdAt: number; lastSeenDay: number; current: boolean };
type PasskeyItem = { id: string; deviceLabel: string; createdAt: number; lastUsedAt: number | null };

async function seedPasskey(userId: string, label = "Mac · Safari"): Promise<string> {
  const id = crypto.randomUUID();
  await db()
    .insert(passkeys)
    .values({ id, userId, credentialId: crypto.randomUUID(), publicKey: "AAAA", counter: 0, transports: "[]", deviceLabel: label, createdAt: Date.now() });
  return id;
}

/** Two logins already used most of the 3/h per-address mail quota (code + notice each). */
async function resetMailQuota(addr: string): Promise<void> {
  await db().delete(authLimits).where(eq(authLimits.key, `mail:${await sha256Hex(addr)}`));
}

async function sessionIds(userId: string): Promise<string[]> {
  return (await db().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId))).map((r) => r.id);
}

describe("sessions", () => {
  it("lists own sessions with current flag", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const phone = await loginCookie(app, deps, addr, IPHONE_UA);
    await loginCookie(app, deps, addr, WIN_UA);
    const res = await call(app, "GET", "sessions", { cookie: phone });
    expect(res.status).toBe(200);
    const { sessions: list } = await res.json<{ sessions: SessionItem[] }>();
    expect(list).toHaveLength(2);
    expect(new Set(list.map((s) => s.id))).toEqual(new Set(await sessionIds(userId)));
    const current = list.find((s) => s.current);
    expect(current?.deviceLabel).toBe("iPhone · Safari");
    expect(list.filter((s) => s.current)).toHaveLength(1);
    expect(list.find((s) => !s.current)?.deviceLabel).toBe("Windows · Chrome");
    for (const s of list) expect(Object.keys(s).sort()).toEqual(["createdAt", "current", "deviceLabel", "id", "lastSeenDay"]);
  });

  it("revoke other session → 204, its requests 401, device_revoked notice", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const phone = await loginCookie(app, deps, addr, IPHONE_UA);
    const laptop = await loginCookie(app, deps, addr, WIN_UA);
    const { sessions: list } = await (await call(app, "GET", "sessions", { cookie: phone })).json<{ sessions: SessionItem[] }>();
    const other = list.find((s) => !s.current);
    await resetMailQuota(addr);
    const res = await call(app, "DELETE", `sessions/${other?.id}`, { cookie: phone, userAgent: IPHONE_UA });
    expect(res.status).toBe(204);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect((await call(app, "GET", "me", { cookie: laptop })).status).toBe(401);
    expect((await call(app, "GET", "me", { cookie: phone })).status).toBe(200);
    expect(await sessionIds(userId)).toHaveLength(1);
    const notice = deps.mailer.sent.at(-1);
    expect(notice?.to).toBe(addr);
    expect(notice?.subject).toBe("Gerät bei Homebase abgemeldet");
    expect(notice?.text).toContain("iPhone · Safari");
  });

  it("revoking the current session acts like logout (cookie cleared, no notice)", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    const cookie = await loginCookie(app, deps, addr);
    const mails = deps.mailer.sent.length;
    const { sessions: list } = await (await call(app, "GET", "sessions", { cookie })).json<{ sessions: SessionItem[] }>();
    const res = await call(app, "DELETE", `sessions/${list[0]?.id}`, { cookie });
    expect(res.status).toBe(204);
    expect(res.headers.get("Set-Cookie")).toMatch(/__Host-session=;.*Max-Age=0/);
    expect((await call(app, "GET", "me", { cookie })).status).toBe(401);
    expect(deps.mailer.sent.length).toBe(mails);
  });

  it("cannot revoke session of another user → 404", async () => {
    const { app, deps } = setup();
    const a = email();
    const b = email();
    await seedAccount(a);
    const userB = await seedAccount(b);
    const cookieA = await loginCookie(app, deps, a);
    const cookieB = await loginCookie(app, deps, b);
    const [idB] = await sessionIds(userB);
    const res = await call(app, "DELETE", `sessions/${idB}`, { cookie: cookieA });
    expect(res.status).toBe(404);
    expect((await call(app, "GET", "me", { cookie: cookieB })).status).toBe(200);
    expect((await call(app, "DELETE", "sessions/not-a-uuid", { cookie: cookieA })).status).toBe(404);
    // Other account's sessions are not listed either.
    const { sessions: list } = await (await call(app, "GET", "sessions", { cookie: cookieA })).json<{ sessions: SessionItem[] }>();
    expect(list.map((s) => s.id)).not.toContain(idB);
  });

  it("sessions routes require a session", async () => {
    const { app } = setup();
    expect((await call(app, "GET", "sessions")).status).toBe(401);
    expect((await call(app, "DELETE", `sessions/${crypto.randomUUID()}`)).status).toBe(401);
    expect((await call(app, "GET", "passkeys")).status).toBe(401);
  });
});

describe("passkeys overview", () => {
  it("lists own passkeys", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const pk = await seedPasskey(userId);
    await seedPasskey(await seedAccount(email()));
    const cookie = await loginCookie(app, deps, addr);
    const res = await call(app, "GET", "passkeys", { cookie });
    expect(res.status).toBe(200);
    const { passkeys: list } = await res.json<{ passkeys: PasskeyItem[] }>();
    expect(list).toHaveLength(1);
    expect(list[0]).toEqual({ id: pk, deviceLabel: "Mac · Safari", createdAt: expect.any(Number), lastUsedAt: null });
  });

  it("delete passkey requires elevation", async () => {
    const { app, deps } = setup();
    const addr = email();
    const userId = await seedAccount(addr);
    const pk = await seedPasskey(userId);
    const cookie = await loginCookie(app, deps, addr, IPHONE_UA);
    await db().update(sessions).set({ elevatedUntil: null }).where(eq(sessions.userId, userId));
    const denied = await call(app, "DELETE", `passkeys/${pk}`, { cookie });
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "elevation_required" });
    expect(await db().select().from(passkeys).where(eq(passkeys.id, pk))).toHaveLength(1);

    await db().update(sessions).set({ elevatedUntil: Date.now() + 60_000 }).where(eq(sessions.userId, userId));
    const res = await call(app, "DELETE", `passkeys/${pk}`, { cookie, userAgent: IPHONE_UA });
    expect(res.status).toBe(204);
    expect(await db().select().from(passkeys).where(eq(passkeys.id, pk))).toHaveLength(0);
    const notice = deps.mailer.sent.at(-1);
    expect(notice?.to).toBe(addr);
    expect(notice?.subject).toBe("Gerät bei Homebase abgemeldet");
  });

  it("cannot delete passkey of another user → 404", async () => {
    const { app, deps } = setup();
    const addr = email();
    await seedAccount(addr);
    const foreign = await seedPasskey(await seedAccount(email()));
    const cookie = await loginCookie(app, deps, addr);
    expect((await call(app, "DELETE", `passkeys/${foreign}`, { cookie })).status).toBe(404);
    expect(await db().select().from(passkeys).where(eq(passkeys.id, foreign))).toHaveLength(1);
    expect((await call(app, "DELETE", "passkeys/xyz", { cookie })).status).toBe(404);
  });
});
