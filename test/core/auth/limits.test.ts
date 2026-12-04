import { env } from "cloudflare:workers";
import { eq, like } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "@/core/auth/crypto";
import { checkLoginLock, clearLoginFailures, recordLoginFailure, takeMailQuota } from "@/core/auth/limits";
import { getDb } from "@/core/db/client";
import { authLimits } from "@/core/db/schema";

const db = () => getDb(env.DB);
const T0 = Date.UTC(2026, 0, 10, 12, 0, 0);
const uid = () => crypto.randomUUID();

async function fail(id: string, n: number, at: number) {
  for (let i = 0; i < n; i++) await recordLoginFailure(db(), id, at);
}

describe("login lock", () => {
  it("locks on the 5th failure, not before", async () => {
    const id = uid();
    await fail(id, 4, T0);
    expect(await checkLoginLock(db(), id, T0)).toEqual({ locked: false });
    await fail(id, 1, T0);
    expect(await checkLoginLock(db(), id, T0)).toEqual({ locked: true });
  });
  it("unlocks after 61 s; next lock lasts 2 min", async () => {
    const id = uid();
    await fail(id, 5, T0);
    expect(await checkLoginLock(db(), id, T0 + 59_000)).toEqual({ locked: true });
    expect(await checkLoginLock(db(), id, T0 + 61_000)).toEqual({ locked: false });
    await fail(id, 5, T0 + 61_000);
    expect(await checkLoginLock(db(), id, T0 + 61_000 + 119_000)).toEqual({ locked: true });
    expect(await checkLoginLock(db(), id, T0 + 61_000 + 121_000)).toEqual({ locked: false });
  });
  it("caps at 60 minutes", async () => {
    const id = uid();
    await fail(id, 5 * 12, T0);
    expect(await checkLoginLock(db(), id, T0 + 59 * 60_000)).toEqual({ locked: true });
    expect(await checkLoginLock(db(), id, T0 + 61 * 60_000)).toEqual({ locked: false });
  });
  it("escalates realistically (failing only when unlocked) up to the 60 min cap", async () => {
    const id = uid();
    let t = T0;
    let longest = 0;
    for (let round = 0; round < 12; round++) {
      while ((await checkLoginLock(db(), id, t)).locked) t += 30_000;
      const start = t;
      for (let i = 0; i < 5; i++) await recordLoginFailure(db(), id, t);
      while ((await checkLoginLock(db(), id, t)).locked) t += 30_000;
      longest = Math.max(longest, t - start);
    }
    expect(longest).toBeGreaterThanOrEqual(60 * 60_000);
    expect(longest).toBeLessThanOrEqual(61 * 60_000);
  });
  it("reaches at least a 16 min lock when the attacker waits out each lock", async () => {
    const id = uid();
    let t = T0;
    const durations: number[] = [];
    for (let round = 0; round < 6; round++) {
      const start = t;
      for (let i = 0; i < 5; i++) await recordLoginFailure(db(), id, t);
      while ((await checkLoginLock(db(), id, t)).locked) t += 10_000;
      durations.push(t - start);
    }
    expect(durations[4]).toBeGreaterThanOrEqual(16 * 60_000);
  });
  it("after a quiet period of 15 min post-lock, counting restarts with a 1 min lock", async () => {
    const id = uid();
    await fail(id, 10, T0); // 2nd lock (2 min)
    const quiet = T0 + 2 * 60_000 + 15 * 60_000;
    await fail(id, 5, quiet);
    expect(await checkLoginLock(db(), id, quiet + 59_000)).toEqual({ locked: true });
    expect(await checkLoginLock(db(), id, quiet + 61_000)).toEqual({ locked: false });
  });
  it("failures older than the 15 min window do not accumulate", async () => {
    const id = uid();
    await fail(id, 4, T0);
    await fail(id, 1, T0 + 16 * 60_000);
    expect(await checkLoginLock(db(), id, T0 + 16 * 60_000)).toEqual({ locked: false });
  });
  it("clearLoginFailures lifts the lock and resets escalation", async () => {
    const id = uid();
    await fail(id, 5, T0);
    await clearLoginFailures(db(), id);
    expect(await checkLoginLock(db(), id, T0)).toEqual({ locked: false });
    await fail(id, 5, T0);
    expect(await checkLoginLock(db(), id, T0 + 61_000)).toEqual({ locked: false });
  });
  it("unknown user is not locked", async () => {
    expect(await checkLoginLock(db(), uid(), T0)).toEqual({ locked: false });
  });
});

describe("mail quota", () => {
  it("3 per hour per address, then address_limit, ok again after 1 h", async () => {
    const email = `${uid()}@example.test`;
    for (let i = 0; i < 3; i++) expect(await takeMailQuota(db(), email, T0)).toBe("ok");
    expect(await takeMailQuota(db(), email, T0)).toBe("address_limit");
    expect(await takeMailQuota(db(), email, T0 + 3_600_000)).toBe("ok");
  });
  it("global limit of 200 per UTC day; limit hits do not count", async () => {
    const day = "2031-03-05";
    const at = Date.parse(`${day}T10:00:00Z`);
    await db().insert(authLimits).values({ key: `mail:global:${day}`, count: 199, windowStart: at });
    const email = `${uid()}@example.test`;
    expect(await takeMailQuota(db(), email, at)).toBe("ok");
    expect(await takeMailQuota(db(), email, at)).toBe("global_limit");
    const g = await db().select().from(authLimits).where(eq(authLimits.key, `mail:global:${day}`));
    expect(g[0]!.count).toBe(200);
    const a = await db().select().from(authLimits).where(eq(authLimits.key, `mail:${await sha256Hex(email)}`));
    expect(a[0]!.count).toBe(1);
    // next UTC day is fresh
    expect(await takeMailQuota(db(), email, at + 86_400_000)).toBe("ok");
  });
  it("address limit does not bump the global counter", async () => {
    const day = "2031-04-05";
    const at = Date.parse(`${day}T10:00:00Z`);
    const email = `${uid()}@example.test`;
    for (let i = 0; i < 4; i++) await takeMailQuota(db(), email, at);
    const g = await db().select().from(authLimits).where(eq(authLimits.key, `mail:global:${day}`));
    expect(g[0]!.count).toBe(3);
  });
  it("never stores a plaintext e-mail", async () => {
    await takeMailQuota(db(), `${uid()}@example.test`, T0);
    const rows = await db().select().from(authLimits).where(like(authLimits.key, "%@%"));
    expect(rows).toEqual([]);
  });
  it("notices use their own bucket of 10 per hour and do not consume the 3 code mails", async () => {
    const day = "2031-05-05";
    const at = Date.parse(`${day}T10:00:00Z`);
    const email = `${uid()}@example.test`;
    for (let i = 0; i < 10; i++) expect(await takeMailQuota(db(), email, at, "notice")).toBe("ok");
    expect(await takeMailQuota(db(), email, at, "notice")).toBe("address_limit");
    for (let i = 0; i < 3; i++) expect(await takeMailQuota(db(), email, at)).toBe("ok");
    expect(await takeMailQuota(db(), email, at)).toBe("address_limit");
    expect(await takeMailQuota(db(), email, at + 3_600_000, "notice")).toBe("ok");
    const n = await db().select().from(authLimits).where(eq(authLimits.key, `notice:${await sha256Hex(email)}`));
    expect(n[0]!.count).toBe(1);
    // notices still count against the global daily limit: 10 + 3 + 1
    const g = await db().select().from(authLimits).where(eq(authLimits.key, `mail:global:${day}`));
    expect(g[0]!.count).toBe(14);
  });
  it("notices are refused at the global daily limit", async () => {
    const day = "2031-06-05";
    const at = Date.parse(`${day}T10:00:00Z`);
    await db().insert(authLimits).values({ key: `mail:global:${day}`, count: 200, windowStart: at });
    expect(await takeMailQuota(db(), `${uid()}@example.test`, at, "notice")).toBe("global_limit");
  });
});
