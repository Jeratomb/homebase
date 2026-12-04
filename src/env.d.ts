// Secrets are not in wrangler.jsonc, so `wrangler types` cannot see them; declared here
// so CI typechecks without a local .env. Optional ones are absent in dev/test.
declare namespace Cloudflare {
  interface Env {
    SMTP_USER?: string;
    SMTP_PASS?: string;
    PASSWORD_PEPPER: string;
    TURNSTILE_SECRET: string;
  }
}
