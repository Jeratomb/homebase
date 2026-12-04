import { createMailer } from "@/core/mail/factory";
import type { Mailer } from "@/core/mail/types";
import { createPwnedChecker } from "./hibp";
import { createTurnstileVerifier } from "./turnstile";

/** Injectable collaborators of the auth routes. */
export type AuthDeps = {
  mailer: Mailer;
  verifyTurnstile(token: string, ip: string): Promise<boolean>;
  /** true = pwned, false = not found, null = service unavailable. */
  isPwned(password: string): Promise<boolean | null>;
  now(): number;
};

/** Throws `config_missing:<NAME>` (never the value) when a required secret is absent or empty. */
export function createDeps(env: Cloudflare.Env): AuthDeps {
  if (!env.PASSWORD_PEPPER) throw new Error("config_missing:PASSWORD_PEPPER");
  if (!env.TURNSTILE_SECRET) throw new Error("config_missing:TURNSTILE_SECRET");
  return {
    mailer: createMailer(env),
    verifyTurnstile: createTurnstileVerifier(env.TURNSTILE_SECRET),
    isPwned: createPwnedChecker(),
    now: () => Date.now(),
  };
}
