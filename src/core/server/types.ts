import type { Context, Hono } from "hono";
import type { ScopedDb } from "@/core/db/scoped";

export type Session = {
  sessionId: string;
  userId: string;
  householdId: string | null;
  role: "founder" | "member" | null;
  isSystemAdmin: boolean;
  /** Unix ms; 0 = never elevated. */
  elevatedUntil: number;
};

/** What modules see: the household guard guarantees a household. */
export type HouseholdSession = Session & { householdId: string; role: "founder" | "member" };

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; session: Session; db: ScopedDb };
};

/** What module code sees: no raw D1 binding (security register H-01); data access goes through c.get("db"). */
export type ModuleEnv = {
  Bindings: Omit<Env, "DB">;
  Variables: { requestId: string; session: HouseholdSession; db: ScopedDb };
};

export type ResolveSession = (c: Context<AppEnv>) => Promise<Session | null>;

/** Path without the /api prefix. */
export type PublicRoute = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
};

/** Mounted under /api/<id>. */
export type ServerModule = { id: string; routes: Hono<ModuleEnv> };
