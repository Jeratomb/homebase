import type { Context } from "hono";
import { log } from "@/core/log";
import type { Mailer, MailMessage } from "@/core/mail/types";
import { ApiError } from "@/core/server/errors";
import { clientIp } from "@/core/server/middleware/rate-limit";
import type { AppEnv } from "@/core/server/types";
import type { AuthDeps } from "./deps";

/** Sends after the response is computed; failures are logged without address or content, never surfaced. */
export function sendLater(c: Context<AppEnv>, mailer: Mailer, mail: MailMessage | null): void {
  if (!mail) return;
  c.executionCtx.waitUntil(
    mailer.send(mail).catch((err: unknown) => {
      log("error", "mail_failed", { module: "auth", errorName: err instanceof Error ? err.name : "unknown" });
    }),
  );
}

/** AppEnv's generated `Env` lacks the secrets declared in src/env.d.ts; same runtime object. */
export function fullEnv(c: Context<AppEnv>): Cloudflare.Env {
  return c.env as Cloudflare.Env;
}

/** Passkey registration and passkey deletion need a freshly confirmed session (A-09). */
export function requireElevated(c: Context<AppEnv>, now: number): void {
  if (c.get("session").elevatedUntil <= now) throw new ApiError(403, "elevation_required");
}

/** Rejects a missing/invalid Turnstile token with 403. */
export async function requireTurnstile(c: Context<AppEnv>, deps: AuthDeps, token: string): Promise<void> {
  if (!(await deps.verifyTurnstile(token, clientIp(c)))) throw new ApiError(403, "turnstile_failed");
}
