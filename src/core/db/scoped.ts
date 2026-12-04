import { and, eq, sql, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { isHouseholdTable, type HouseholdTable } from "./household-table";

type Managed = "id" | "householdId" | "createdAt";

export interface ScopedDb {
  readonly householdId: string;
  /**
   * `where` may only reference columns of `table`: subqueries into other tables
   * are NOT household-filtered. It is parenthesised before being ANDed with the scope.
   */
  findMany<T extends HouseholdTable>(table: T, where?: SQL): Promise<T["$inferSelect"][]>;
  findById<T extends HouseholdTable>(table: T, id: string): Promise<T["$inferSelect"] | undefined>;
  insert<T extends HouseholdTable>(table: T, values: Omit<T["$inferInsert"], Managed>): Promise<T["$inferSelect"]>;
  update<T extends HouseholdTable>(
    table: T,
    id: string,
    values: Partial<Omit<T["$inferInsert"], Managed>>,
  ): Promise<T["$inferSelect"] | undefined>;
  remove(table: HouseholdTable, id: string): Promise<boolean>;
}

/** Defence in depth: drop managed keys even if a caller bypasses the types. */
function stripManaged(values: object): Record<string, unknown> {
  const out: Record<string, unknown> = { ...values };
  delete out.id;
  delete out.householdId;
  delete out.createdAt;
  return out;
}

/**
 * The only data-access path for modules. Every query is ANDed with
 * `table.householdId = householdId`; managed columns cannot be written.
 *
 * Typing note: Drizzle's generic builders cannot be expressed over the abstract
 * HouseholdTable, so values passed to / rows returned from the builders are cast
 * here (and only here). Public signatures stay fully typed per table.
 */
export function createScopedDb(d1: D1Database, householdId: string): ScopedDb {
  const db = drizzle(d1);
  // Defence in depth: the types already reject unbranded tables (e.g. `users`); a cast must not bypass it.
  const own = (table: HouseholdTable) => {
    if (!isHouseholdTable(table)) throw new Error("not a household table");
    return eq(table.householdId, householdId);
  };
  const byId = (table: HouseholdTable, id: string) => and(own(table), eq(table.id, id));

  // No `this` below: methods must keep working when destructured.
  const findById: ScopedDb["findById"] = async (table, id) => {
    const rows = await db.select().from(table).where(byId(table, id)).limit(1);
    return rows[0];
  };

  return {
    householdId,

    async findMany(table, where) {
      // Parenthesise the caller's fragment: a raw top-level OR must not escape the household filter.
      return db.select().from(table).where(where ? and(own(table), sql`(${where})`) : own(table));
    },

    findById,

    async insert(table, values) {
      if (!isHouseholdTable(table)) throw new Error("not a household table");
      const rows = await db
        .insert(table)
        .values({ ...stripManaged(values), householdId } as never)
        .returning();
      const row = rows[0];
      if (!row) throw new Error("insert returned no row");
      return row;
    },

    async update(table, id, values) {
      const clean = stripManaged(values);
      if (Object.keys(clean).length === 0) return findById(table, id);
      const rows = await db.update(table).set(clean).where(byId(table, id)).returning();
      return rows[0];
    },

    async remove(table, id) {
      const rows = await db.delete(table).where(byId(table, id)).returning({ id: table.id });
      return rows.length > 0;
    },
  };
}
