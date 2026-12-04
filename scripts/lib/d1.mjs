import { execFileSync } from "node:child_process";
import { assertCliSafeEmail, normalizeEmail } from "./email.mjs";

/** Validates before any SQL is built; throws on anything unsafe. */
export function safeEmail(raw) {
  const email = typeof raw === "string" ? normalizeEmail(raw) : null;
  if (email === null) throw new Error("Ungültige E-Mail-Adresse.");
  assertCliSafeEmail(email);
  return email;
}

/** Splits argv into positional args and the target (--local default, --remote opt-in). */
export function parseArgs(argv) {
  const positional = argv.filter((a) => a !== "--remote" && a !== "--local");
  return { positional, target: argv.includes("--remote") ? "--remote" : "--local" };
}

/** Default runner: no shell, SQL is a single argv element. Returns wrangler's JSON stdout. */
export function wranglerRunner(target, sql) {
  return execFileSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "homebase", target, "--json", "--command", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
}

export function parseResults(stdout) {
  try {
    const parsed = JSON.parse(stdout);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const defaultIo = {
  out: (s) => console.log(s),
  err: (s) => console.error(s),
};
