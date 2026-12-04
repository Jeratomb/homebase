import { env } from "cloudflare:workers";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/core/db/client";
import { households, sessions, users } from "@/core/db/schema";
import { createScopedDb } from "@/core/db/scoped";
import { notes } from "../fixtures/notes-module/schema";
import { seedHousehold } from "../helpers";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let A: string;
let B: string;

beforeEach(async () => {
  A = await seedHousehold("A");
  B = await seedHousehold("B");
});

describe("scoped db", () => {
  it("insert sets householdId from scope", async () => {
    const row = await createScopedDb(env.DB, A).insert(notes, { text: "x" });
    expect(row.householdId).toBe(A);
    expect(row.id).toMatch(UUID);
    expect(typeof row.createdAt).toBe("number");
  });

  it("insert ignores householdId passed at runtime", async () => {
    const row = await createScopedDb(env.DB, A).insert(notes, { text: "x", householdId: B } as never);
    const stored = await getDb(env.DB).select().from(notes).where(eq(notes.id, row.id));
    expect(stored[0]?.householdId).toBe(A);
  });

  it("findMany only returns own household", async () => {
    const a = createScopedDb(env.DB, A);
    const b = createScopedDb(env.DB, B);
    await a.insert(notes, { text: "a1" });
    await a.insert(notes, { text: "a2" });
    await b.insert(notes, { text: "b1" });
    await b.insert(notes, { text: "b2" });
    const rows = await a.findMany(notes);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.householdId === A)).toBe(true);
  });

  it("findMany combines extra filter with household filter", async () => {
    await createScopedDb(env.DB, B).insert(notes, { text: "b-only" });
    expect(await createScopedDb(env.DB, A).findMany(notes, eq(notes.text, "b-only"))).toEqual([]);
  });

  it("raw sql OR in where cannot escape household filter", async () => {
    await createScopedDb(env.DB, B).insert(notes, { text: "b-secret" });
    const a = createScopedDb(env.DB, A);
    await a.insert(notes, { text: "x" });
    const rows = await a.findMany(notes, sql`${notes.text} = 'x' or 1 = 1`);
    expect(rows).toHaveLength(1);
    expect(rows.every((r) => r.householdId === A)).toBe(true);
  });

  it("methods work when destructured", async () => {
    const { findMany, findById, insert, update, remove } = createScopedDb(env.DB, A);
    const row = await insert(notes, { text: "d" });
    expect(await findById(notes, row.id)).toBeDefined();
    expect((await update(notes, row.id, { text: "d2" }))?.text).toBe("d2");
    expect((await update(notes, row.id, {}))?.text).toBe("d2");
    expect(await findMany(notes)).toHaveLength(1);
    expect(await remove(notes, row.id)).toBe(true);
  });

  it("findById of other household returns undefined", async () => {
    const row = await createScopedDb(env.DB, B).insert(notes, { text: "b" });
    expect(await createScopedDb(env.DB, A).findById(notes, row.id)).toBeUndefined();
    expect(await createScopedDb(env.DB, B).findById(notes, row.id)).toEqual(row);
  });

  it("update of other household returns undefined and changes nothing", async () => {
    const row = await createScopedDb(env.DB, B).insert(notes, { text: "b" });
    expect(await createScopedDb(env.DB, A).update(notes, row.id, { text: "hacked" })).toBeUndefined();
    expect((await createScopedDb(env.DB, B).findById(notes, row.id))?.text).toBe("b");
  });

  it("update cannot move a row to another household", async () => {
    const a = createScopedDb(env.DB, A);
    const row = await a.insert(notes, { text: "a" });
    const updated = await a.update(notes, row.id, { text: "a2", householdId: B } as never);
    expect(updated?.householdId).toBe(A);
    expect(updated?.text).toBe("a2");
    expect(await createScopedDb(env.DB, B).findById(notes, row.id)).toBeUndefined();
  });

  it("remove of other household returns false and keeps row", async () => {
    const row = await createScopedDb(env.DB, B).insert(notes, { text: "b" });
    expect(await createScopedDb(env.DB, A).remove(notes, row.id)).toBe(false);
    expect(await createScopedDb(env.DB, B).findById(notes, row.id)).toBeDefined();
    expect(await createScopedDb(env.DB, B).remove(notes, row.id)).toBe(true);
  });

  it("D1 enforces foreign keys (cascade precondition)", async () => {
    const pragma = await env.DB.prepare("PRAGMA foreign_keys").first<{ foreign_keys: number }>();
    expect(pragma?.foreign_keys).toBe(1);
    await expect(createScopedDb(env.DB, crypto.randomUUID()).insert(notes, { text: "orphan" })).rejects.toThrow();
  });

  it("deleting a household cascades", async () => {
    const a = createScopedDb(env.DB, A);
    const b = createScopedDb(env.DB, B);
    await a.insert(notes, { text: "a" });
    await b.insert(notes, { text: "b" });
    expect(await a.findMany(notes)).toHaveLength(1);
    await getDb(env.DB).delete(households).where(eq(households.id, A));
    expect(await a.findMany(notes)).toHaveLength(0);
    expect(await b.findMany(notes)).toHaveLength(1);
  });

  it("account tables are rejected by the types and at runtime", async () => {
    const a = createScopedDb(env.DB, A);
    // Type level: only tables created with householdTable() carry the brand.
    const typeOnly = () => {
      // @ts-expect-error users is an account table, not a household table
      void a.findMany(users);
      // @ts-expect-error users is an account table, not a household table
      void a.update(users, "x", { isSystemAdmin: true });
      // @ts-expect-error sessions is an account table, not a household table
      void a.remove(sessions, "x");
      // @ts-expect-error households itself is not a household table
      void a.findById(households, "x");
    };
    void typeOnly;
    // Runtime (defence in depth against casts).
    await expect(a.findMany(users as never)).rejects.toThrow("not a household table");
    await expect(a.update(users as never, "x", { isSystemAdmin: true } as never)).rejects.toThrow("not a household table");
    await expect(a.insert(users as never, {} as never)).rejects.toThrow("not a household table");
    await expect(a.findMany(notes)).resolves.toEqual([]);
  });
});
