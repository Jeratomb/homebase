import { createMiddleware } from "hono/factory";
import { createScopedDb } from "@/core/db/scoped";
import { ApiError } from "../errors";
import type { AppEnv, PublicRoute, ResolveSession } from "../types";

const BUILTIN_PUBLIC: PublicRoute[] = [{ method: "GET", path: "/health" }];

/** Default-deny: every route requires a session unless listed as public. */
export function auth(resolveSession: ResolveSession, publicRoutes: PublicRoute[] = []) {
  const allowed = new Set([...BUILTIN_PUBLIC, ...publicRoutes].map((r) => `${r.method} ${r.path}`));
  return createMiddleware<AppEnv>(async (c, next) => {
    const path = c.req.path.replace(/^\/api/, "");
    if (allowed.has(`${c.req.method} ${path}`)) return next();
    const session = await resolveSession(c);
    if (!session) throw new ApiError(401, "unauthorized");
    c.set("session", session);
    c.set("db", createScopedDb(c.env.DB, session.householdId));
    await next();
  });
}
