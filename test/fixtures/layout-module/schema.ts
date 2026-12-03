import { text } from "drizzle-orm/sqlite-core";
import { householdTable } from "@/core/db/household-table";

/** Layout guard: a module laid out per spec 4.3. Compiled by both tsc projects; see tsconfig.*.json. */
export const layoutRows = householdTable("layout_rows", { label: text("label").notNull() });
