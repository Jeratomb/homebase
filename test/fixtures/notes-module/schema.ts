import { text } from "drizzle-orm/sqlite-core";
import { householdTable } from "@/core/db/household-table";

/** Test-only household-bound table; mirrors test/fixtures/migrations/0001_test_notes.sql. */
export const notes = householdTable("test_notes", { text: text("text").notNull() });
