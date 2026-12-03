import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Unix ms (UTC). */
  createdAt: integer("created_at").notNull(),
});
