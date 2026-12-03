import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";

/** Unscoped Drizzle client. For core only (auth, household management); modules must use ScopedDb. */
export function getDb(d1: D1Database): DrizzleD1Database {
  return drizzle(d1);
}
