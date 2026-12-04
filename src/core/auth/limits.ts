import { eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { authLimits } from "@/core/db/schema";
import { sha256Hex } from "./crypto";

const FAIL_WINDOW_MS = 15 * 60_000;
const FAILS_PER_LOCK = 5;
const MAX_LOCK_MIN = 60;
const MAIL_WINDOW_MS = 3_600_000;
const MAIL_PER_ADDRESS = 3;
const NOTICE_PER_ADDRESS = 10;
const MAIL_GLOBAL_PER_DAY = 200;

/*
 * Login lock policy (row `login:<userId>`; userId is not PII, rows exist only for real accounts).
 * `count` is the failure counter. Every FAILS_PER_LOCK-th failure (5, 10, 15, ...) sets
 * locked_until = now + min(60, 2^(count/5 - 1)) minutes, i.e. 1, 2, 4, ... max 60 min.
 * Escalation persists while failures keep coming. The counter restarts at 1 (new window,
 * escalation reset) only after a quiet period: the 15 min window has elapsed AND the last lock
 * expired at least 15 min ago (so waiting out a lock and guessing again keeps escalating).
 * A successful login calls clearLoginFailures (row deleted). Passkey logins never check this lock.
 * recordLoginFailure is one atomic upsert statement.
 */
/** Key of the login-lock row (also used by the password reset batch in flows.ts). */
export const loginLimitKey = (userId: string): string => `login:${userId}`;

export async function checkLoginLock(db: DrizzleD1Database, userId: string, now: number): Promise<{ locked: boolean }> {
  const [row] = await db.select({ lockedUntil: authLimits.lockedUntil }).from(authLimits).where(eq(authLimits.key, loginLimitKey(userId)));
  return { locked: row?.lockedUntil != null && row.lockedUntil > now };
}

export async function recordLoginFailure(db: DrizzleD1Database, userId: string, now: number): Promise<void> {
  // SQLite evaluates all SET expressions against the OLD row, so the reset condition is repeated.
  const reset = sql`(${authLimits.windowStart} + ${FAIL_WINDOW_MS} <= ${now} AND (${authLimits.lockedUntil} IS NULL OR ${authLimits.lockedUntil} + ${FAIL_WINDOW_MS} <= ${now}))`;
  const newCount = sql`(CASE WHEN ${reset} THEN 1 ELSE ${authLimits.count} + 1 END)`;
  await db
    .insert(authLimits)
    .values({ key: loginLimitKey(userId), count: 1, windowStart: now, lockedUntil: null })
    .onConflictDoUpdate({
      target: authLimits.key,
      set: {
        count: newCount,
        windowStart: sql`(CASE WHEN ${reset} THEN ${now} ELSE ${authLimits.windowStart} END)`,
        lockedUntil: sql`(CASE WHEN ${newCount} % ${FAILS_PER_LOCK} = 0
          THEN ${now} + min(${MAX_LOCK_MIN}, 1 << min(${newCount} / ${FAILS_PER_LOCK} - 1, 6)) * 60000
          ELSE ${authLimits.lockedUntil} END)`,
      },
    });
}

export async function clearLoginFailures(db: DrizzleD1Database, userId: string): Promise<void> {
  await db.delete(authLimits).where(eq(authLimits.key, loginLimitKey(userId)));
}

/*
 * Mail quota: 3/h per address for code/link mails (key `mail:<sha256(normalized email)>`, window
 * restarts after 1 h); security notices use a separate bucket (`notice:<sha256>`, 10/h), so notices
 * never eat the code/link budget and anonymous code requests cannot suppress notices. Both kinds
 * count against 200/UTC day global (key `mail:global:<YYYY-MM-DD>`). Counters increase only on "ok":
 * both rows are read first, then (only if ok) incremented in one batch. A concurrent race can
 * overshoot by a request or two; acceptable for a coarse abuse limit.
 */
/** Read-only: true when the global daily mail limit is reached (no counter is written). */
export async function globalMailExhausted(db: DrizzleD1Database, now: number): Promise<boolean> {
  const key = `mail:global:${new Date(now).toISOString().slice(0, 10)}`;
  const [row] = await db.select({ count: authLimits.count }).from(authLimits).where(eq(authLimits.key, key));
  return (row?.count ?? 0) >= MAIL_GLOBAL_PER_DAY;
}

export async function takeMailQuota(
  db: DrizzleD1Database,
  email: string,
  now: number,
  kind: "code" | "notice" = "code",
): Promise<"ok" | "address_limit" | "global_limit"> {
  const day = new Date(now).toISOString().slice(0, 10);
  const globalKey = `mail:global:${day}`;
  const addrKey = `${kind === "notice" ? "notice" : "mail"}:${await sha256Hex(email)}`;
  const perAddress = kind === "notice" ? NOTICE_PER_ADDRESS : MAIL_PER_ADDRESS;
  const rows = await db.select().from(authLimits).where(sql`${authLimits.key} IN (${globalKey}, ${addrKey})`);
  const g = rows.find((r) => r.key === globalKey);
  const a = rows.find((r) => r.key === addrKey);
  if ((g?.count ?? 0) >= MAIL_GLOBAL_PER_DAY) return "global_limit";
  const addrActive = a !== undefined && a.windowStart + MAIL_WINDOW_MS > now;
  if (addrActive && a.count >= perAddress) return "address_limit";

  const dayStart = Date.parse(`${day}T00:00:00Z`);
  await db.batch([
    db
      .insert(authLimits)
      .values({ key: globalKey, count: 1, windowStart: dayStart })
      .onConflictDoUpdate({ target: authLimits.key, set: { count: sql`${authLimits.count} + 1` } }),
    db
      .insert(authLimits)
      .values({ key: addrKey, count: 1, windowStart: now })
      .onConflictDoUpdate({
        target: authLimits.key,
        set: addrActive
          ? { count: sql`${authLimits.count} + 1` }
          : { count: 1, windowStart: now },
      }),
  ]);
  return "ok";
}
