import type { Context, Hono } from "hono";
import type { ScopedDb } from "@/core/db/scoped";

export type Session = {
  userId: string;
  householdId: string;
  role: "founder" | "member";
  isSystemAdmin: boolean;
};

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; session: Session; db: ScopedDb };
};

export type ResolveSession = (c: Context<AppEnv>) => Promise<Session | null>;

/** Path without the /api prefix. */
export type PublicRoute = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
};

/** Mounted under /api/<id>. */
export type ServerModule = { id: string; routes: Hono<AppEnv> };
