import type { Mailer } from "@/core/mail/types";

/** Injectable collaborators of the auth routes. `createDeps(env)` follows with the verifiers (Task 6). */
export type AuthDeps = {
  mailer: Mailer;
  verifyTurnstile(token: string, ip: string): Promise<boolean>;
  /** true = pwned, false = not found, null = service unavailable. */
  isPwned(password: string): Promise<boolean | null>;
  now(): number;
};
