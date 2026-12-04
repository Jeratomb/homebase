import { Hono, type Context } from "hono";
import { z } from "zod";
import { log } from "@/core/log";
import type { Mailer, MailMessage } from "@/core/mail/types";
import { ApiError } from "@/core/server/errors";
import { clientIp, rateLimit } from "@/core/server/middleware/rate-limit";
import type { AppEnv, PublicRoute } from "@/core/server/types";
import { jsonBody } from "@/core/server/validate";
import type { AuthDeps } from "./deps";
import { normalizeEmail } from "./email";
import {
  completePasswordLogin,
  completePasswordReset,
  completeRegistration,
  getMe,
  PASSWORD_MAX,
  PASSWORD_MIN,
  startPasswordLogin,
  startPasswordReset,
  startRegistration,
  type FlowCtx,
} from "./flows";
import { clearSessionCookie, revokeSession, setSessionCookie } from "./session";

/** Paths without /api. Everything else under /api/auth requires a session (default deny). */
export const authPublicRoutes: PublicRoute[] = [
  { method: "GET", path: "/auth/config" },
  { method: "POST", path: "/auth/register/start" },
  { method: "POST", path: "/auth/register/verify" },
  { method: "POST", path: "/auth/login/password" },
  { method: "POST", path: "/auth/login/verify" },
  { method: "POST", path: "/auth/password/forgot" },
  { method: "POST", path: "/auth/password/reset" },
];

const email = z
  .string()
  .max(320)
  .transform((raw, ctx) => {
    const normalized = normalizeEmail(raw);
    if (normalized === null) {
      ctx.addIssue({ code: "custom", message: "invalid_email" });
      return z.NEVER;
    }
    return normalized;
  });
const password = z.string().max(PASSWORD_MAX);
const turnstileToken = z.string().max(2048);
const codeBody = z.object({ flowId: z.string().max(64), code: z.string().regex(/^\d{6}$/) });

/** Sends after the response is computed; failures are logged without address or content, never surfaced. */
function sendLater(c: Context<AppEnv>, mailer: Mailer, mail: MailMessage | null): void {
  if (!mail) return;
  c.executionCtx.waitUntil(
    mailer.send(mail).catch((err: unknown) => {
      log("error", "mail_failed", { module: "auth", errorName: err instanceof Error ? err.name : "unknown" });
    }),
  );
}

async function requireTurnstile(c: Context<AppEnv>, deps: AuthDeps, token: string): Promise<void> {
  if (!(await deps.verifyTurnstile(token, clientIp(c)))) throw new ApiError(403, "turnstile_failed");
}

/** AppEnv's generated `Env` lacks the secrets declared in src/env.d.ts; same runtime object. */
function fullEnv(c: Context<AppEnv>): Cloudflare.Env {
  return c.env as Cloudflare.Env;
}

/** Mounted under /api/auth. Uses raw D1 (account tables are not household-scoped), never c.get("db"). */
export function createAuthRoutes(makeDeps: (env: Cloudflare.Env) => AuthDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const loginLimit = rateLimit((env) => env.RL_LOGIN, clientIp);
  const ctxOf = (c: Context<AppEnv>, deps: AuthDeps): FlowCtx => ({
    d1: c.env.DB,
    deps,
    pepper: fullEnv(c).PASSWORD_PEPPER,
    appOrigin: c.env.APP_ORIGIN,
  });

  app.get("/config", (c) => c.json({ turnstileSiteKey: c.env.TURNSTILE_SITE_KEY }));

  app.post(
    "/register/start",
    loginLimit,
    jsonBody(z.object({ email, password, turnstileToken })),
    async (c) => {
      const deps = makeDeps(fullEnv(c));
      const body = c.req.valid("json");
      // Counted in code points, so 12 emoji/umlauts count as 12 characters.
      if (Array.from(body.password).length < PASSWORD_MIN) throw new ApiError(400, "password_too_short");
      await requireTurnstile(c, deps, body.turnstileToken);
      // null (service down) is accepted on purpose: availability first (spec 4.3).
      if ((await deps.isPwned(body.password)) === true) throw new ApiError(400, "password_pwned");
      const { flowId, mail } = await startRegistration(ctxOf(c, deps), body.email, body.password);
      sendLater(c, deps.mailer, mail);
      return c.json({ flowId }, 202);
    },
  );

  app.post("/register/verify", loginLimit, jsonBody(codeBody), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const { flowId, code } = c.req.valid("json");
    const { user, token, mail } = await completeRegistration(ctxOf(c, deps), flowId, code, c.req.header("User-Agent"));
    setSessionCookie(c, token);
    sendLater(c, deps.mailer, mail);
    return c.json({ user }, 201);
  });

  app.post(
    "/login/password",
    loginLimit,
    // Email is not normalized by the schema here: a malformed address must look like an unknown one.
    jsonBody(z.object({ email: z.string().max(320), password, turnstileToken })),
    async (c) => {
      const deps = makeDeps(fullEnv(c));
      const body = c.req.valid("json");
      await requireTurnstile(c, deps, body.turnstileToken);
      const { flowId, mail } = await startPasswordLogin(ctxOf(c, deps), normalizeEmail(body.email), body.password);
      sendLater(c, deps.mailer, mail);
      return c.json({ flowId }, 202);
    },
  );

  app.post("/login/verify", loginLimit, jsonBody(codeBody), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const { flowId, code } = c.req.valid("json");
    const { user, token, mail } = await completePasswordLogin(ctxOf(c, deps), flowId, code, c.req.header("User-Agent"));
    setSessionCookie(c, token);
    sendLater(c, deps.mailer, mail);
    return c.json({ user }, 200);
  });

  app.post(
    "/password/forgot",
    loginLimit,
    // Not normalized by the schema: a malformed address must look like an unknown one.
    jsonBody(z.object({ email: z.string().max(320), turnstileToken })),
    async (c) => {
      const deps = makeDeps(fullEnv(c));
      const body = c.req.valid("json");
      await requireTurnstile(c, deps, body.turnstileToken);
      const mail = await startPasswordReset(ctxOf(c, deps), normalizeEmail(body.email));
      sendLater(c, deps.mailer, mail);
      return c.body(null, 202);
    },
  );

  app.post(
    "/password/reset",
    loginLimit,
    jsonBody(z.object({ token: z.string().max(128), password })),
    async (c) => {
      const deps = makeDeps(fullEnv(c));
      const body = c.req.valid("json");
      const mail = await completePasswordReset(ctxOf(c, deps), body.token, body.password, c.req.header("User-Agent"), async () => {
        if (Array.from(body.password).length < PASSWORD_MIN) throw new ApiError(400, "password_too_short");
        if ((await deps.isPwned(body.password)) === true) throw new ApiError(400, "password_pwned");
      });
      sendLater(c, deps.mailer, mail);
      return c.body(null, 204);
    },
  );

  app.get("/me", async (c) => {
    const session = c.get("session");
    const row = await getMe(c.env.DB, session.userId);
    if (!row) throw new ApiError(401, "unauthorized");
    return c.json({
      user: {
        id: session.userId,
        email: row.email,
        isSystemAdmin: session.isSystemAdmin,
        householdId: session.householdId,
        role: session.role,
      },
      elevatedUntil: session.elevatedUntil,
    });
  });

  app.post("/logout", async (c) => {
    const session = c.get("session");
    await revokeSession(c.env.DB, session.userId, session.sessionId);
    // Last Set-Cookie wins over a possible sliding re-issue from resolveSession.
    clearSessionCookie(c);
    return c.body(null, 204);
  });

  return app;
}
