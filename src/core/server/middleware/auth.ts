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
    // Hono serves HEAD with the GET handler, so HEAD must match GET public routes.
    const method = c.req.method === "HEAD" ? "GET" : c.req.method;
    if (allowed.has(`${method} ${path}`)) return next();
    const session = await resolveSession(c);
    if (!session) throw new ApiError(401, "unauthorized");
    c.set("session", session);
    c.set("db", createScopedDb(c.env.DB, session.householdId));
    await next();
  });
}
