import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { createScopedDb } from "@/core/db/scoped";
import { ApiError, notFound, onError } from "./errors";
import { auth } from "./middleware/auth";
import { limitBody } from "./middleware/body-limit";
import { noStore } from "./middleware/no-store";
import { originCheck } from "./middleware/origin-check";
import { clientIp, rateLimit } from "./middleware/rate-limit";
import { requestId } from "./middleware/request-id";
import { securityHeaders } from "./middleware/security-headers";
import type { AppEnv, PublicRoute, ResolveSession, ServerModule, Session } from "./types";

const MODULE_ID = /^[a-z][a-z0-9-]*$/;
/** Modules need a household: without one 403, with one `db` is scoped to it. Public routes (no session) pass untouched. */
const householdGuard = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get("session") as Session | undefined;
  if (session) {
    if (session.householdId === null) throw new ApiError(403, "no_household");
    c.set("db", createScopedDb(c.env.DB, session.householdId));
  }
  await next();
});

const RESERVED_IDS = new Set(["health", "auth", "households"]);

export function createApp(opts: {
  modules: ServerModule[];
  resolveSession: ResolveSession;
  publicRoutes?: PublicRoute[];
  /** Mounted under /api/auth; protected by default like everything else. */
  authRoutes?: Hono<AppEnv>;
}): Hono<AppEnv> {
  const seen = new Set<string>();
  for (const m of opts.modules) {
    if (!MODULE_ID.test(m.id)) throw new Error(`invalid module id: ${JSON.stringify(m.id)}`);
    if (RESERVED_IDS.has(m.id)) throw new Error(`reserved module id: ${m.id}`);
    if (seen.has(m.id)) throw new Error(`duplicate module id: ${m.id}`);
    seen.add(m.id);
  }
  const app = new Hono<AppEnv>().basePath("/api");

  app.use(requestId);
  app.use(securityHeaders);
  app.use(noStore);
  app.use(limitBody);
  app.use(originCheck);
  app.use(rateLimit((env) => env.RL_ANON, clientIp));
  app.use(auth(opts.resolveSession, opts.publicRoutes));
  app.use(rateLimit((env) => env.RL_SESSION, (c) => (c.get("session") as Session | undefined)?.sessionId ?? null));

  app.get("/health", (c) => c.json({ status: "ok" }));
  if (opts.authRoutes) app.route("/auth", opts.authRoutes);
  for (const m of opts.modules) {
    app.use(`/${m.id}`, householdGuard);
    app.use(`/${m.id}/*`, householdGuard);
    app.route("/" + m.id, m.routes);
  }

  app.notFound(notFound);
  app.onError(onError);
  // basePath() returns a cloned Hono (not built by our constructor call); the type is identical.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  return app;
}
