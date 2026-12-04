import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "@/core/db/client";
import { households, passkeys, sessions, users } from "@/core/db/schema";
import { seedHousehold } from "../../helpers";

const db = () => getDb(env.DB);

function user(over: Partial<typeof users.$inferInsert> = {}): typeof users.$inferInsert {
  return {
    id: crypto.randomUUID(),
    email: `${crypto.randomUUID()}@example.test`,
    passwordHash: "v1$1$c2FsdA$aGFzaA",
    createdAt: Date.now(),
    passwordChangedAt: Date.now(),
    ...over,
  };
}

describe("account tables", () => {
  it("users.email unique", async () => {
    const email = "dup@example.test";
    await db().insert(users).values(user({ email }));
    await expect(db().insert(users).values(user({ email }))).rejects.toThrow();
  });

  it("deleting a user cascades sessions and passkeys", async () => {
    const u = user();
    await db().insert(users).values(u);
    await db().insert(sessions).values({
      id: crypto.randomUUID(),
      userId: u.id,
      tokenHash: crypto.randomUUID(),
      deviceLabel: "test",
      createdAt: Date.now(),
      expiresAt: Date.now() + 1000,
      lastSeenDay: 0,
    });
    await db().insert(passkeys).values({
      id: crypto.randomUUID(),
      userId: u.id,
      credentialId: crypto.randomUUID(),
      publicKey: "pk",
      counter: 0,
      deviceLabel: "test",
      createdAt: Date.now(),
    });
    await db().delete(users).where(eq(users.id, u.id));
    expect(await db().select().from(sessions).where(eq(sessions.userId, u.id))).toEqual([]);
    expect(await db().select().from(passkeys).where(eq(passkeys.userId, u.id))).toEqual([]);
  });

  it("deleting a household sets users.household_id null", async () => {
    const householdId = await seedHousehold();
    const u = user({ householdId, role: "founder" });
    await db().insert(users).values(u);
    await db().delete(households).where(eq(households.id, householdId));
    const [row] = await db().select().from(users).where(eq(users.id, u.id));
    expect(row?.householdId).toBeNull();
  });
});
