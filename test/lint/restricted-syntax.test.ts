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
