import { Hono, type Context } from "hono";
import type { AppEnv } from "@/core/server/types";
import { idParam } from "@/core/server/validate";
import type { AuthDeps } from "./deps";
import { deletePasskey, listPasskeys, listSessions, revokeOwnSession, type PasskeyCtx } from "./passkeys";
import { fullEnv, requireElevated, sendLater } from "./route-utils";
import { clearSessionCookie } from "./session";

/** Device overview (session required): own sessions and passkeys, each revocable. */
export function createDeviceRoutes(makeDeps: (env: Cloudflare.Env) => AuthDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const pctx = (c: Context<AppEnv>, deps: AuthDeps): PasskeyCtx => ({ d1: c.env.DB, appOrigin: c.env.APP_ORIGIN, now: deps.now() });

  app.get("/sessions", async (c) => {
    const deps = makeDeps(fullEnv(c));
    const session = c.get("session");
    return c.json({ sessions: await listSessions(pctx(c, deps), session.userId, session.sessionId) });
  });

  app.delete("/sessions/:id", idParam(), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const session = c.get("session");
    const id = c.req.param("id");
    const mail = await revokeOwnSession(pctx(c, deps), session.userId, session.sessionId, id, c.req.header("User-Agent"));
    // Revoking the current session is a logout: drop the cookie too (last Set-Cookie wins).
    if (id === session.sessionId) clearSessionCookie(c);
    sendLater(c, deps.mailer, mail);
    return c.body(null, 204);
  });

  app.get("/passkeys", async (c) => {
    const deps = makeDeps(fullEnv(c));
    return c.json({ passkeys: await listPasskeys(pctx(c, deps), c.get("session").userId) });
  });

  app.delete("/passkeys/:id", idParam(), async (c) => {
    const deps = makeDeps(fullEnv(c));
    requireElevated(c, deps.now());
    const mail = await deletePasskey(pctx(c, deps), c.get("session").userId, c.req.param("id"), c.req.header("User-Agent"));
    sendLater(c, deps.mailer, mail);
    return c.body(null, 204);
  });

  return app;
}
