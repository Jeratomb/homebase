import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { cleanupAuth } from "@/core/auth/cleanup";
import { getDb } from "@/core/db/client";
import { authFlows, authLimits, passwordResets, sessions, users, webauthnChallenges } from "@/core/db/schema";

const db = () => getDb(env.DB);
const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const DAY = 86_400_000;
const uid = () => crypto.randomUUID();

describe("cleanupAuth", () => {
  it("removes only expired rows and keeps active locks", async () => {
    const d = db();
    const userId = uid();
    await d.insert(users).values({
      id: userId, email: `${uid()}@x.de`, passwordHash: "h", createdAt: NOW, passwordChangedAt: NOW,
    });
    const tag = uid();
    const k = (s: string) => `${tag}:${s}`;

    await d.insert(authFlows).values([
      { idHash: k("f-old"), purpose: "login", email: "a@x.de", codeHash: "c", expiresAt: NOW - 1 },
      { idHash: k("f-ok"), purpose: "login", email: "a@x.de", codeHash: "c", expiresAt: NOW + 1000 },
    ]);
    await d.insert(webauthnChallenges).values([
      { id: k("w-old"), challenge: "c", purpose: "login", expiresAt: NOW - 1 },
      { id: k("w-ok"), challenge: "c", purpose: "login", expiresAt: NOW + 1000 },
    ]);
    await d.insert(passwordResets).values([
      { tokenHash: k("p-exp"), userId, expiresAt: NOW - 1 },
      { tokenHash: k("p-used"), userId, expiresAt: NOW + 1000, usedAt: NOW - 5 },
      { tokenHash: k("p-ok"), userId, expiresAt: NOW + 1000 },
    ]);
    const sess = (s: string, expiresAt: number) => ({
      id: k(s), userId, tokenHash: k(s), deviceLabel: "d", createdAt: NOW - DAY, expiresAt, lastSeenDay: 0,
    });
    await d.insert(sessions).values([sess("s-old", NOW), sess("s-ok", NOW + 1000)]);
    await d.insert(authLimits).values([
      { key: k("l-old"), count: 1, windowStart: NOW - 3 * DAY },
      { key: k("l-old-lockdone"), count: 5, windowStart: NOW - 3 * DAY, lockedUntil: NOW - 2 * DAY },
      { key: k("l-old-locked"), count: 5, windowStart: NOW - 3 * DAY, lockedUntil: NOW + 60_000 },
      { key: k("l-fresh"), count: 1, windowStart: NOW - DAY },
    ]);

    const { deleted } = await cleanupAuth(d, NOW);
    expect(deleted).toBe(1 + 1 + 2 + 1 + 2);

    const has = async (table: SQLiteTable, col: SQLiteColumn, id: string) =>
      (await d.select().from(table).where(eq(col, k(id)))).length === 1;
    expect(await has(authFlows, authFlows.idHash, "f-old")).toBe(false);
    expect(await has(authFlows, authFlows.idHash, "f-ok")).toBe(true);
    expect(await has(webauthnChallenges, webauthnChallenges.id, "w-old")).toBe(false);
    expect(await has(webauthnChallenges, webauthnChallenges.id, "w-ok")).toBe(true);
    expect(await has(passwordResets, passwordResets.tokenHash, "p-exp")).toBe(false);
    expect(await has(passwordResets, passwordResets.tokenHash, "p-used")).toBe(false);
    expect(await has(passwordResets, passwordResets.tokenHash, "p-ok")).toBe(true);
    expect(await has(sessions, sessions.id, "s-old")).toBe(false);
    expect(await has(sessions, sessions.id, "s-ok")).toBe(true);
    expect(await has(authLimits, authLimits.key, "l-old")).toBe(false);
    expect(await has(authLimits, authLimits.key, "l-old-lockdone")).toBe(false);
    expect(await has(authLimits, authLimits.key, "l-old-locked")).toBe(true);
    expect(await has(authLimits, authLimits.key, "l-fresh")).toBe(true);
  });
});
