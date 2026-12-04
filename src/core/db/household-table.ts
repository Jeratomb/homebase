import { index, integer, sqliteTable, text, type SQLiteColumn, type SQLiteColumnBuilderBase, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { households } from "./schema";

/**
 * Brand set only by householdTable() (non-enumerable, so Drizzle and drizzle-kit ignore it).
 * Account tables such as `users` also have id/householdId/createdAt columns; without the brand
 * they would structurally match HouseholdTable and be reachable through ScopedDb.
 */
export const HOUSEHOLD_TABLE: unique symbol = Symbol("homebase.householdTable");

/** Any table created with householdTable(): has the three standard columns and the brand. */
export type HouseholdTable = SQLiteTable & {
  id: SQLiteColumn;
  householdId: SQLiteColumn;
  createdAt: SQLiteColumn;
  readonly [HOUSEHOLD_TABLE]: true;
};

export function isHouseholdTable(table: object): table is HouseholdTable {
  return (table as Partial<Record<typeof HOUSEHOLD_TABLE, unknown>>)[HOUSEHOLD_TABLE] === true;
}

/**
 * Defines a household-bound table. Every module table must be created with this
 * so it carries `id`, `householdId` (FK -> households, ON DELETE CASCADE, indexed)
 * and `createdAt` (Unix ms).
 */
export function householdTable<TName extends string, TCols extends Record<string, SQLiteColumnBuilderBase>>(
  name: TName,
  columns: TCols,
) {
  const table = sqliteTable(
    name,
    {
      id: text("id")
        .primaryKey()
        .$defaultFn(() => crypto.randomUUID()),
      householdId: text("household_id")
        .notNull()
        .references(() => households.id, { onDelete: "cascade" }),
      createdAt: integer("created_at")
        .notNull()
        .$defaultFn(() => Date.now()),
      ...columns,
    },
    (t) => [index(`${name}_household_id_idx`).on(t.householdId)],
  );
  Object.defineProperty(table, HOUSEHOLD_TABLE, { value: true, enumerable: false });
  return table as typeof table & { readonly [HOUSEHOLD_TABLE]: true };
}
