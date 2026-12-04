import { pathToFileURL } from "node:url";
import { defaultIo, parseArgs, parseResults, safeEmail, wranglerRunner } from "./lib/d1.mjs";

const USAGE = "Usage: pnpm whitelist add|remove|list [email] [--remote]";

/** One single statement; the email is validated (allow-list) before it is quoted. */
export function buildSql(action, rawEmail, now = Date.now()) {
  if (action === "list") return "SELECT email, added_at FROM whitelist ORDER BY email";
  const email = safeEmail(rawEmail);
  if (action === "add") {
    return `INSERT OR IGNORE INTO whitelist (email, added_at) VALUES ('${email}', ${Math.trunc(now)})`;
  }
  if (action === "remove") return `DELETE FROM whitelist WHERE email = '${email}'`;
  throw new Error("Unbekannte Aktion.");
}

export function run(argv, runner = wranglerRunner, io = defaultIo) {
  const { positional, target } = parseArgs(argv);
  const [action, email] = positional;
  let sql;
  try {
    if (!["add", "remove", "list"].includes(action ?? "")) throw new Error(USAGE);
    if (action !== "list" && email === undefined) throw new Error(USAGE);
    sql = buildSql(action, email);
  } catch (e) {
    io.err(e instanceof Error ? e.message : "Fehler");
    return 1;
  }
  try {
    const stdout = runner(target, sql);
    if (action === "list") {
      const rows = parseResults(stdout)[0]?.results ?? [];
      if (rows.length === 0) io.out("(leer)");
      for (const r of rows) io.out(`${String(r.email)}\t${new Date(Number(r.added_at)).toISOString()}`);
    } else {
      io.out("OK");
    }
    return 0;
  } catch {
    io.err("wrangler-Aufruf fehlgeschlagen.");
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv.slice(2));
}
