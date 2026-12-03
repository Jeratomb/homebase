import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without type declarations
import { checkConfig, parseJsonc } from "../../scripts/check-config.mjs";

type Input = { wranglerText: string; headersText: string; gitignoreText: string };
const check = checkConfig as (input: Input) => string[];
const jsonc = parseJsonc as (text: string) => unknown;

const wrangler = `{
  // comment
  "preview_urls": false, /* block */
  "assets": { "run_worker_first": ["/api/*"], },
  "vars": { "APP_ORIGIN": "http://localhost:5173" }
}`;
const headers = `/*
  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'
  X-Frame-Options: DENY
`;
const gitignore = "node_modules/\n.env\n.env.*\n";
const ok: Input = { wranglerText: wrangler, headersText: headers, gitignoreText: gitignore };

describe("checkConfig", () => {
  it("accepts a valid configuration", () => {
    expect(check(ok)).toEqual([]);
  });
  it("parses JSONC without breaking // inside strings", () => {
    expect(jsonc(wrangler)).toMatchObject({ vars: { APP_ORIGIN: "http://localhost:5173" } });
  });
  it("flags missing or true preview_urls", () => {
    const missing = wrangler.replace('"preview_urls": false,', "");
    expect(check({ ...ok, wranglerText: missing }).join("\n")).toContain("preview_urls");
    const on = wrangler.replace("false", "true");
    expect(check({ ...ok, wranglerText: on }).join("\n")).toContain("preview_urls");
  });
  it("flags run_worker_first without /api/*", () => {
    const bad = wrangler.replace('["/api/*"]', "[]");
    expect(check({ ...ok, wranglerText: bad }).join("\n")).toContain("run_worker_first");
    const bool = wrangler.replace('["/api/*"]', "false");
    expect(check({ ...ok, wranglerText: bool }).join("\n")).toContain("run_worker_first");
  });
  it("flags missing Content-Security-Policy", () => {
    const bad = "/*\n  X-Frame-Options: DENY\n";
    expect(check({ ...ok, headersText: bad }).join("\n")).toContain("Content-Security-Policy");
  });
  it("flags missing frame-ancestors 'none'", () => {
    const bad = "/*\n  Content-Security-Policy: default-src 'self'\n";
    expect(check({ ...ok, headersText: bad }).join("\n")).toContain("frame-ancestors");
  });
  it("requires the CSP under the /* rule", () => {
    const bad = "/other\n  Content-Security-Policy: frame-ancestors 'none'\n";
    expect(check({ ...ok, headersText: bad }).length).toBeGreaterThan(0);
  });
  it("flags .gitignore without a .env line", () => {
    expect(check({ ...ok, gitignoreText: "node_modules/\n.env.*\n" }).join("\n")).toContain(".env");
  });
  it("reports unparsable wrangler config clearly", () => {
    expect(check({ ...ok, wranglerText: "{ nope" }).join("\n")).toContain("wrangler");
  });
});
