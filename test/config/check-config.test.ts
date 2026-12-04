import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without type declarations
import { checkConfig, parseJsonc } from "../../scripts/check-config.mjs";

type Input = { wranglerText: string; headersText: string; gitignoreText: string };
const check = checkConfig as (input: Input) => string[];
const jsonc = parseJsonc as (text: string) => unknown;

const wrangler = `{
  // comment
  "preview_urls": false, /* block */
  "compatibility_flags": ["nodejs_compat"],
  "ratelimits": [
    { "name": "RL_ANON", "namespace_id": "1001", "simple": { "limit": 60, "period": 60 } },
    { "name": "RL_SESSION", "namespace_id": "1002", "simple": { "limit": 300, "period": 60 } },
    { "name": "RL_LOGIN", "namespace_id": "1003", "simple": { "limit": 5, "period": 60 } }
  ],
  "assets": { "run_worker_first": ["/api/*"], },
  "vars": { "APP_ORIGIN": "http://localhost:5173" }
}`;
const headers = `/*
  Content-Security-Policy: default-src 'self'; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'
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
    const bad = "/*\n  Content-Security-Policy: default-src 'self'; frame-src https://challenges.cloudflare.com\n";
    expect(check({ ...ok, headersText: bad }).join("\n")).toContain("frame-ancestors");
  });
  it("requires the CSP under the /* rule", () => {
    const bad = "/other\n  Content-Security-Policy: frame-ancestors 'none'; frame-src https://challenges.cloudflare.com\n";
    expect(check({ ...ok, headersText: bad }).length).toBeGreaterThan(0);
  });
  it("flags missing nodejs_compat", () => {
    const bad = wrangler.replace('["nodejs_compat"]', "[]");
    expect(check({ ...ok, wranglerText: bad }).join("\n")).toContain("nodejs_compat");
  });
  it.each(["RL_ANON", "RL_SESSION", "RL_LOGIN"])("flags missing rate limit binding %s", (name) => {
    const bad = wrangler.replace(`"name": "${name}"`, '"name": "OTHER"');
    expect(check({ ...ok, wranglerText: bad }).join("\n")).toContain(name);
  });
  it("flags missing ratelimits section", () => {
    const bad = wrangler.replace(/"ratelimits": \[[\s\S]*?\n  \],/, "");
    expect(check({ ...ok, wranglerText: bad }).join("\n")).toContain("RL_ANON");
  });
  it("requires frame-src to allow exactly the Turnstile origin", () => {
    const none = "/*\n  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'\n";
    expect(check({ ...ok, headersText: none }).join("\n")).toContain("frame-src");
    const wide = "/*\n  Content-Security-Policy: frame-src https://challenges.cloudflare.com https://evil.example; frame-ancestors 'none'\n";
    expect(check({ ...ok, headersText: wide }).join("\n")).toContain("frame-src");
    const star = "/*\n  Content-Security-Policy: frame-src *; frame-ancestors 'none'\n";
    expect(check({ ...ok, headersText: star }).join("\n")).toContain("frame-src");
  });
  it("flags .gitignore without a .env line", () => {
    expect(check({ ...ok, gitignoreText: "node_modules/\n.env.*\n" }).join("\n")).toContain(".env");
  });
  it("reports unparsable wrangler config clearly", () => {
    expect(check({ ...ok, wranglerText: "{ nope" }).join("\n")).toContain("wrangler");
  });
});
