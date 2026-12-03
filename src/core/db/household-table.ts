import { index, integer, sqliteTable, text, type SQLiteColumn, type SQLiteColumnBuilderBase, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { households } from "./schema";

/** Any table created with householdTable(): has the three standard columns. */
export type HouseholdTable = SQLiteTable & {
  id: SQLiteColumn;
  householdId: SQLiteColumn;
  createdAt: SQLiteColumn;
};

/**
 * Defines a household-bound table. Every module table must be created with this
 * so it carries `id`, `householdId` (FK -> households, ON DELETE CASCADE, indexed)
 * and `createdAt` (Unix ms).
 */
export function householdTable<TName extends string, TCols extends Record<string, SQLiteColumnBuilderBase>>(
  name: TName,
  columns: TCols,
) {
  return sqliteTable(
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
}
