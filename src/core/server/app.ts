import { Hono } from "hono";
import { notFound, onError } from "./errors";
import { auth } from "./middleware/auth";
import { limitBody } from "./middleware/body-limit";
import { noStore } from "./middleware/no-store";
import { originCheck } from "./middleware/origin-check";
import { requestId } from "./middleware/request-id";
import { securityHeaders } from "./middleware/security-headers";
import type { AppEnv, PublicRoute, ResolveSession, ServerModule } from "./types";

export function createApp(opts: {
  modules: ServerModule[];
  resolveSession: ResolveSession;
  publicRoutes?: PublicRoute[];
}): Hono<AppEnv> {
  const app = new Hono<AppEnv>().basePath("/api");

  app.use(requestId);
  app.use(securityHeaders);
  app.use(noStore);
  app.use(limitBody);
  app.use(originCheck);
  app.use(auth(opts.resolveSession, opts.publicRoutes));

  app.get("/health", (c) => c.json({ status: "ok" }));
  for (const m of opts.modules) app.route("/" + m.id, m.routes);

  app.notFound(notFound);
  app.onError(onError);
  // basePath() returns a cloned Hono (not built by our constructor call); the type is identical.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  return app;
}
