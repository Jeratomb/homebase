import { pathToFileURL } from "node:url";
import { defaultIo, parseArgs, parseResults, safeEmail, wranglerRunner } from "./lib/d1.mjs";

const USAGE = "Usage: pnpm admin grant|revoke <email> [--remote]";

export function buildAdminSql(action, rawEmail) {
  const email = safeEmail(rawEmail);
  if (action === "grant") return `UPDATE users SET is_system_admin = 1 WHERE email = '${email}'`;
  if (action === "revoke") return `UPDATE users SET is_system_admin = 0 WHERE email = '${email}'`;
  throw new Error("Unbekannte Aktion.");
}

export function run(argv, runner = wranglerRunner, io = defaultIo) {
  const { positional, target } = parseArgs(argv);
  const [action, email] = positional;
  let sql;
  try {
    if (!["grant", "revoke"].includes(action ?? "") || email === undefined) throw new Error(USAGE);
    sql = buildAdminSql(action, email);
  } catch (e) {
    io.err(e instanceof Error ? e.message : "Fehler");
    return 1;
  }
  try {
    const changes = parseResults(runner(target, sql))[0]?.meta?.changes ?? 0;
    if (changes < 1) {
      io.err("Kein Konto mit dieser E-Mail gefunden.");
      return 1;
    }
    io.out("OK");
    return 0;
  } catch {
    io.err("wrangler-Aufruf fehlgeschlagen.");
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv.slice(2));
}
