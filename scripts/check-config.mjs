// Prueft sicherheitsrelevante Konfiguration (wrangler.jsonc, public/_headers, .gitignore).
// Aufruf: `pnpm check:config` (Exit 0 = ok, 1 = Fehler).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Entfernt // und /* *\/ Kommentare sowie Trailing Commas, ohne Strings anzutasten. */
function stripJsonc(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && n === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) throw new Error("unterminated block comment");
      i = end + 2;
    } else {
      out += c;
      i++;
    }
  }
  // Trailing Commas vor } oder ] entfernen (Strings sind bereits getrennt zu behandeln).
  let res = "";
  i = 0;
  while (i < out.length) {
    const c = out[i];
    if (c === '"') {
      let j = i + 1;
      while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
      res += out.slice(i, j + 1);
      i = j + 1;
    } else if (c === ",") {
      const rest = out.slice(i + 1).match(/^\s*([}\]])/);
      if (!rest) res += c;
      i++;
    } else {
      res += c;
      i++;
    }
  }
  return res;
}

export function parseJsonc(text) {
  return JSON.parse(stripJsonc(text));
}

/** Liefert die Header-Zeilen des `/*`-Blocks in _headers. */
function wildcardBlock(headersText) {
  const lines = headersText.split(/\r?\n/);
  const block = [];
  let inside = false;
  for (const line of lines) {
    if (/^\S/.test(line)) inside = line.trim() === "/*";
    else if (inside) block.push(line.trim());
  }
  return block;
}

export function checkConfig({ wranglerText, headersText, gitignoreText }) {
  const errors = [];

  let wrangler;
  try {
    wrangler = parseJsonc(wranglerText);
  } catch (e) {
    errors.push(`wrangler.jsonc konnte nicht gelesen werden (wrangler parse error): ${e.message}`);
  }
  if (wrangler) {
    if (wrangler.preview_urls !== false) {
      errors.push("wrangler.jsonc: preview_urls muss explizit false sein.");
    }
    const first = wrangler.assets?.run_worker_first;
    if (!Array.isArray(first) || !first.includes("/api/*")) {
      errors.push('wrangler.jsonc: assets.run_worker_first muss "/api/*" enthalten.');
    }
  }

  if (wrangler) {
    if (!Array.isArray(wrangler.compatibility_flags) || !wrangler.compatibility_flags.includes("nodejs_compat")) {
      errors.push("wrangler.jsonc: compatibility_flags muss nodejs_compat enthalten.");
    }
    const limits = Array.isArray(wrangler.ratelimits) ? wrangler.ratelimits : [];
    for (const name of ["RL_ANON", "RL_SESSION", "RL_LOGIN"]) {
      if (!limits.some((r) => r?.name === name)) {
        errors.push(`wrangler.jsonc: ratelimits braucht die Bindung ${name}.`);
      }
    }
  }

  const block = wildcardBlock(headersText);
  const csp = block.find((l) => l.toLowerCase().startsWith("content-security-policy:"));
  if (!csp) {
    errors.push("public/_headers: Content-Security-Policy fehlt im /*-Block.");
  } else {
    if (!/(^|[;:\s])frame-ancestors\s+'none'/.test(csp)) {
      errors.push("public/_headers: CSP braucht frame-ancestors 'none'.");
    }
    const frameSrc = csp.match(/(?:^|[;:\s])frame-src\s+([^;]*)/i);
    const sources = frameSrc ? frameSrc[1].trim().split(/\s+/) : [];
    if (sources.length !== 1 || sources[0] !== "https://challenges.cloudflare.com") {
      errors.push("public/_headers: CSP frame-src muss genau https://challenges.cloudflare.com erlauben.");
    }
  }

  const ignored = gitignoreText.split(/\r?\n/).map((l) => l.trim());
  if (!ignored.includes(".env")) {
    errors.push(".gitignore: Zeile .env fehlt.");
  }

  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), "..", "..");
  const read = (p) => readFileSync(resolve(root, p), "utf8");
  const errors = checkConfig({
    wranglerText: read("wrangler.jsonc"),
    headersText: read("public/_headers"),
    gitignoreText: read(".gitignore"),
  });
  if (errors.length > 0) {
    console.error("Konfigurationspruefung fehlgeschlagen:");
    for (const e of errors) console.error(` - ${e}`);
    process.exit(1);
  }
  console.log("Konfigurationspruefung ok.");
}
