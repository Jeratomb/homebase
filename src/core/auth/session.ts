import { and, eq, ne } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { getDb } from "@/core/db/client";
import { sessions, users } from "@/core/db/schema";
import type { AppEnv, Session } from "@/core/server/types";
import { isTokenFormat, randomToken, sha256Hex } from "./crypto";
import { deviceLabel } from "./device";

const DAY_MS = 86_400_000;
const SESSION_DAYS = 30;
/** Length of the "freshly confirmed" window (elevatedUntil), spec A-09. */
export const ELEVATION_MS = 10 * 60_000;
const COOKIE_NAME = "session"; // hono's `host` prefix makes it __Host-session
const COOKIE_OPTS = { prefix: "host", path: "/", secure: true, httpOnly: true, sameSite: "Strict" } as const;

export async function createSession(
  d1: D1Database,
  userId: string,
  opts: { now: number; userAgent?: string; elevated: boolean },
): Promise<{ token: string; sessionId: string }> {
  const token = randomToken();
  const sessionId = crypto.randomUUID();
  await getDb(d1)
    .insert(sessions)
    .values({
      id: sessionId,
      userId,
      tokenHash: await sha256Hex(token),
      deviceLabel: deviceLabel(opts.userAgent),
      createdAt: opts.now,
      expiresAt: opts.now + SESSION_DAYS * DAY_MS,
      lastSeenDay: Math.floor(opts.now / DAY_MS),
      elevatedUntil: opts.elevated ? opts.now + ELEVATION_MS : null,
    });
  return { token, sessionId };
}

/** Cookie missing or malformed: no D1 access. Otherwise one indexed read; expiry extended at most once per UTC day. */
export async function resolveSession(c: Context<AppEnv>): Promise<Session | null> {
  const token = getCookie(c, COOKIE_NAME, "host");
  if (!token || !isTokenFormat(token)) return null;
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenDay: sessions.lastSeenDay,
      elevatedUntil: sessions.elevatedUntil,
      userId: users.id,
      householdId: users.householdId,
      role: users.role,
      isSystemAdmin: users.isSystemAdmin,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, await sha256Hex(token)))
    .limit(1);
  const row = rows[0];
  const now = Date.now();
  if (!row || row.expiresAt <= now) return null;
  const today = Math.floor(now / DAY_MS);
  if (row.lastSeenDay !== today) {
    await db
      .update(sessions)
      .set({ lastSeenDay: today, expiresAt: now + SESSION_DAYS * DAY_MS })
      .where(eq(sessions.id, row.sessionId));
    // Slide the browser-side lifetime too (at most one Set-Cookie per day).
    setSessionCookie(c, token);
  }
  const role = row.role === "founder" || row.role === "member" ? row.role : null;
  const household = role ? row.householdId : null;
  return {
    sessionId: row.sessionId,
    userId: row.userId,
    householdId: household,
    role: household ? role : null,
    isSystemAdmin: row.isSystemAdmin,
    elevatedUntil: row.elevatedUntil ?? 0,
  };
}

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, COOKIE_NAME, token, { ...COOKIE_OPTS, maxAge: SESSION_DAYS * 86_400 });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, COOKIE_NAME, COOKIE_OPTS);
}

export async function revokeSession(d1: D1Database, userId: string, sessionId: string): Promise<boolean> {
  const rows = await getDb(d1)
    .delete(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .returning({ id: sessions.id });
  return rows.length > 0;
}

export async function revokeAllSessions(d1: D1Database, userId: string, exceptSessionId?: string): Promise<void> {
  await getDb(d1)
    .delete(sessions)
    .where(
      exceptSessionId === undefined
        ? eq(sessions.userId, userId)
        : and(eq(sessions.userId, userId), ne(sessions.id, exceptSessionId)),
    );
}

export async function setElevated(d1: D1Database, sessionId: string, until: number): Promise<void> {
  await getDb(d1).update(sessions).set({ elevatedUntil: until }).where(eq(sessions.id, sessionId));
}
