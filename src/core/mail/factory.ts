import { createConsoleMailer } from "./console";
import { createSmtpMailer } from "./smtp";
import type { KindedMailer } from "./types";

export type MailEnv = { SMTP_USER?: string; SMTP_PASS?: string; APP_ORIGIN: string };

/**
 * SMTP when both secrets are set. Console mailer only when they are missing AND the origin is local
 * dev (runtime gate: deployed origins are https). Otherwise a mailer that fails closed.
 */
/** Exactly http://localhost[:port]; a prefix check would also accept e.g. http://localhost.evil.com. */
function isLocalDevOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && url.hostname === "localhost";
  } catch {
    return false;
  }
}

export function createMailer(env: MailEnv): KindedMailer {
  if (env.SMTP_USER && env.SMTP_PASS) return createSmtpMailer({ user: env.SMTP_USER, pass: env.SMTP_PASS });
  if (isLocalDevOrigin(env.APP_ORIGIN)) return createConsoleMailer();
  return {
    kind: "unconfigured",
    send() {
      return Promise.reject(new Error("mail_not_configured"));
    },
  };
}
