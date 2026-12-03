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
