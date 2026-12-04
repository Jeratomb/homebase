import { and, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { authFlows, authLimits, passwordResets, sessions, webauthnChallenges } from "@/core/db/schema";

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

/** Daily housekeeping: drops expired auth rows. Returns how many rows were removed. */
export async function cleanupAuth(db: DrizzleD1Database, now: number): Promise<{ deleted: number }> {
  const results = await db.batch([
    db.delete(authFlows).where(lte(authFlows.expiresAt, now)),
    db.delete(webauthnChallenges).where(lte(webauthnChallenges.expiresAt, now)),
    db.delete(passwordResets).where(or(lte(passwordResets.expiresAt, now), isNotNull(passwordResets.usedAt))),
    db.delete(sessions).where(lte(sessions.expiresAt, now)),
    // Never drop a row whose lock is still running.
    db
      .delete(authLimits)
      .where(
        and(lt(authLimits.windowStart, now - TWO_DAYS_MS), or(isNull(authLimits.lockedUntil), lte(authLimits.lockedUntil, now))),
      ),
  ]);
  const deleted = results.reduce((sum, r) => sum + (r.meta.changes), 0);
  return { deleted };
}
