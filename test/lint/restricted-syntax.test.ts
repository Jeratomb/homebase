import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// Fixtures live in test/lint/fixtures (ignored by repo-wide `pnpm lint`);
// they are linted here with ignore:false against the real config.
const eslint = new ESLint({ overrideConfigFile: "eslint.config.js", ignore: false });

async function lint(filePath: string) {
  const [result] = await eslint.lintFiles([filePath]);
  return result?.messages ?? [];
}

describe("restricted syntax", () => {
  it("sql.raw is forbidden", async () => {
    const messages = await lint("test/lint/fixtures/src/modules/x/server.ts");
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toContain("sql.raw");
    expect(messages[0]?.message).toContain("I-01");
  });

  it("dangerouslySetInnerHTML is forbidden", async () => {
    const messages = await lint("test/lint/fixtures/src/core/ui/X.tsx");
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toContain("dangerouslySetInnerHTML");
    expect(messages[0]?.message).toContain("F-01");
  });
});

const FIXTURE = "test/lint/fixtures/src/modules/x/evasion.ts";

async function lintText(code: string, filePath = FIXTURE) {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages ?? [];
}

describe("evasions", () => {
  const bad: [string, string][] = [
    ["computed sql[\"raw\"]", 'import { sql } from "drizzle-orm"; sql["raw"]("x");'],
    ["destructured raw", 'import { sql } from "drizzle-orm"; const { raw } = sql; raw("x");'],
    ["aliased import", 'import { sql as s } from "drizzle-orm"; s.raw("x");'],
    ["namespace import", 'import * as d from "drizzle-orm"; d.sql.raw("x");'],
    ["spread dangerouslySetInnerHTML", "const p = { ...{ dangerouslySetInnerHTML: x } };"],
    ["createElement dangerouslySetInnerHTML", 'createElement("div", { dangerouslySetInnerHTML });'],
    ["string-key dangerouslySetInnerHTML", 'const p = { "dangerouslySetInnerHTML": x };'],
    ["import.meta.glob", 'const m = import.meta.glob("../../core/db/*");'],
  ];
  for (const [name, code] of bad) {
    it(`flags ${name}`, async () => {
      const messages = await lintText(code);
      expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(true);
    });
  }

  it("allows ordinary drizzle usage", async () => {
    const messages = await lintText(
      'import { sql, eq, and } from "drizzle-orm"; export const q = [sql`a = ${1}`, eq, and];',
    );
    expect(messages).toHaveLength(0);
  });
});

describe("module DB isolation (security register H-01)", () => {
  const bad: [string, string][] = [
    ["c.env.DB.prepare", 'export const f = (c: any) => c.env.DB.prepare("select 1").all();'],
    ['c.env["DB"]', 'export const f = (c: any) => c.env["DB"];'],
    ["destructured DB", "export const f = (c: any) => { const { DB } = c.env; return DB; };"],
    ["destructured DB with alias", "export const f = (c: any) => { const { DB: d } = c.env; return d; };"],
    ["destructured DB parameter", "export const f = ({ DB }: any) => DB;"],
    ["cloudflare:workers import", 'import { env } from "cloudflare:workers"; export const e = env;'],
  ];
  for (const [name, code] of bad) {
    it(`flags ${name} in module code`, async () => {
      const messages = await lintText(code);
      const m = messages.find((x) => x.ruleId === "no-restricted-syntax");
      expect(m?.message).toContain("H-01");
    });
  }

  it("does not restrict core code", async () => {
    const messages = await lintText("export const f = (c: any) => c.env.DB;", "test/lint/fixtures/src/core/server/x.ts");
    expect(messages.filter((m) => m.ruleId === "no-restricted-syntax")).toHaveLength(0);
  });

  it("still applies the global rules in module code", async () => {
    const messages = await lintText('import { sql } from "drizzle-orm"; sql.raw("x");');
    expect(messages.some((m) => m.message.includes("I-01"))).toBe(true);
  });
});
