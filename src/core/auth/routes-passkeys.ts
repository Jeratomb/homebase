import { Hono, type Context } from "hono";
import { z } from "zod";
import { ApiError } from "@/core/server/errors";
import type { AppEnv } from "@/core/server/types";
import { jsonBody } from "@/core/server/validate";
import type { AuthDeps } from "./deps";
import { completeElevation, startElevation, type FlowCtx } from "./flows";
import {
  elevateOptions,
  elevateWithPasskey,
  passkeyLogin,
  passkeyLoginOptions,
  registerPasskey,
  registrationOptions,
  type PasskeyCtx,
} from "./passkeys";
import { fullEnv, requireElevated, sendLater } from "./route-utils";
import { setSessionCookie } from "./session";

const b64url = z.string().max(16_384).regex(/^[A-Za-z0-9_-]*$/);
const credentialBase = {
  id: b64url.max(1024),
  rawId: b64url.max(1024),
  type: z.literal("public-key"),
  authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
  // Not used by the server; accepted (bounded by the body limit) for browser compatibility.
  clientExtensionResults: z.record(z.string(), z.unknown()),
};
const assertion = z.object({
  ...credentialBase,
  response: z.object({
    clientDataJSON: b64url,
    authenticatorData: b64url,
    signature: b64url,
    userHandle: b64url.max(1024).optional(),
  }),
});
const attestation = z.object({
  ...credentialBase,
  response: z.object({
    clientDataJSON: b64url,
    attestationObject: b64url,
    authenticatorData: b64url.optional(),
    transports: z.array(z.string().max(32)).max(10).optional(),
    publicKeyAlgorithm: z.number().int().optional(),
    publicKey: b64url.optional(),
  }),
});
const challengeId = z.string().max(64);
const codeBody = z.object({ flowId: z.string().max(64), code: z.string().regex(/^\d{6}$/) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Passkey login (public), elevation (mail code / passkey) and passkey registration (session + elevation).
 * No Turnstile and no RL_LOGIN here (R3/R5): RL_ANON and RL_SESSION cover these routes.
 */
export function createPasskeyRoutes(makeDeps: (env: Cloudflare.Env) => AuthDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const pctx = (c: Context<AppEnv>, deps: AuthDeps): PasskeyCtx => ({ d1: c.env.DB, appOrigin: c.env.APP_ORIGIN, now: deps.now() });
  const fctx = (c: Context<AppEnv>, deps: AuthDeps): FlowCtx => ({
    d1: c.env.DB,
    deps,
    pepper: fullEnv(c).PASSWORD_PEPPER,
    appOrigin: c.env.APP_ORIGIN,
  });

  app.post("/passkey/login/options", async (c) => {
    const deps = makeDeps(fullEnv(c));
    return c.json(await passkeyLoginOptions(pctx(c, deps)));
  });

  // Any malformed body is the same 401 as every other failure (no validation_error details).
  app.post("/passkey/login/verify", async (c) => {
    const deps = makeDeps(fullEnv(c));
    const parsed = z.object({ challengeId, response: assertion }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success || !UUID.test(parsed.data.challengeId)) throw new ApiError(401, "invalid_credentials");
    const { challengeId: id, response } = parsed.data;
    const { user, token } = await passkeyLogin(pctx(c, deps), id, response, c.req.header("User-Agent"));
    setSessionCookie(c, token);
    return c.json({ user }, 200);
  });

  app.post("/elevate/start", async (c) => {
    const deps = makeDeps(fullEnv(c));
    const { flowId, mail } = await startElevation(fctx(c, deps), c.get("session").userId);
    sendLater(c, deps.mailer, mail);
    return c.json({ flowId }, 202);
  });

  app.post("/elevate/verify", jsonBody(codeBody), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const { flowId, code } = c.req.valid("json");
    const session = c.get("session");
    await completeElevation(fctx(c, deps), session.userId, session.sessionId, flowId, code);
    return c.body(null, 204);
  });

  app.post("/elevate/passkey/options", async (c) => {
    const deps = makeDeps(fullEnv(c));
    return c.json(await elevateOptions(pctx(c, deps), c.get("session").userId));
  });

  app.post("/elevate/passkey/verify", jsonBody(z.object({ challengeId, response: assertion })), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const body = c.req.valid("json");
    const session = c.get("session");
    if (!UUID.test(body.challengeId)) throw new ApiError(400, "passkey_rejected");
    await elevateWithPasskey(pctx(c, deps), session.userId, session.sessionId, body.challengeId, body.response);
    return c.body(null, 204);
  });

  app.post("/passkey/register/options", async (c) => {
    const deps = makeDeps(fullEnv(c));
    requireElevated(c, deps.now());
    return c.json(await registrationOptions(pctx(c, deps), c.get("session").userId));
  });

  app.post("/passkey/register/verify", async (c, next) => {
    // Elevation before body validation: a non-elevated session learns nothing else.
    requireElevated(c, makeDeps(fullEnv(c)).now());
    await next();
  }, jsonBody(z.object({ challengeId, response: attestation })), async (c) => {
    const deps = makeDeps(fullEnv(c));
    const body = c.req.valid("json");
    if (!UUID.test(body.challengeId)) throw new ApiError(400, "passkey_rejected");
    const { passkey, mail } = await registerPasskey(
      pctx(c, deps),
      c.get("session").userId,
      body.challengeId,
      body.response,
      c.req.header("User-Agent"),
    );
    sendLater(c, deps.mailer, mail);
    return c.json({ passkey }, 201);
  });

  return app;
}
