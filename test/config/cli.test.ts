import { describe, expect, it, vi } from "vitest";
import type { Runner } from "../../scripts/lib/d1.mjs";
import { buildAdminSql, run as runAdmin } from "../../scripts/admin.mjs";
import { buildSql, run as runWhitelist } from "../../scripts/whitelist.mjs";

const BAD = ["x'@y.de", "x;drop@y.de", "x y@z.de", 'x"@y.de', "x\n@y.de", "x\u0000@y.de", `${"a".repeat(250)}@x.de`];

function mk(result = "[]") {
  return { runner: vi.fn<Runner>(() => result), out: vi.fn(), err: vi.fn() };
}

describe("whitelist buildSql", () => {
  it("builds exactly one statement with the quoted email", () => {
    expect(buildSql("add", "anna@x.de", 1000)).toBe(
      "INSERT OR IGNORE INTO whitelist (email, added_at) VALUES ('anna@x.de', 1000)",
    );
    expect(buildSql("remove", "anna@x.de")).toBe("DELETE FROM whitelist WHERE email = 'anna@x.de'");
    expect(buildSql("list")).toBe("SELECT email, added_at FROM whitelist ORDER BY email");
  });
  it.each(BAD)("throws for %j", (v) => {
    expect(() => buildSql("add", v)).toThrow();
  });
});

describe("admin buildAdminSql", () => {
  it("builds grant/revoke", () => {
    expect(buildAdminSql("grant", "anna@x.de")).toBe("UPDATE users SET is_system_admin = 1 WHERE email = 'anna@x.de'");
    expect(buildAdminSql("revoke", "anna@x.de")).toBe("UPDATE users SET is_system_admin = 0 WHERE email = 'anna@x.de'");
  });
  it.each(BAD)("throws for %j", (v) => {
    expect(() => buildAdminSql("grant", v)).toThrow();
  });
});

describe("whitelist run", () => {
  it.each(BAD)("rejects %j with exit 1 and no runner call", (v) => {
    const m = mk();
    expect(runWhitelist(["add", v], m.runner, m)).toBe(1);
    expect(m.runner).not.toHaveBeenCalled();
    expect(m.err).toHaveBeenCalled();
  });
  it("defaults to --local and passes --remote on request", () => {
    const a = mk();
    expect(runWhitelist(["add", "Anna@X.de"], a.runner, a)).toBe(0);
    expect(a.runner.mock.calls[0]?.[0]).toBe("--local");
    expect(a.runner.mock.calls[0]?.[1]).toContain("'anna@x.de'");
    const b = mk();
    expect(runWhitelist(["remove", "anna@x.de", "--remote"], b.runner, b)).toBe(0);
    expect(b.runner.mock.calls[0]?.[0]).toBe("--remote");
  });
  it("rejects unknown actions and missing email", () => {
    const m = mk();
    expect(runWhitelist(["frobnicate"], m.runner, m)).toBe(1);
    expect(runWhitelist(["add"], m.runner, m)).toBe(1);
    expect(m.runner).not.toHaveBeenCalled();
  });
  it("list prints only emails and added_at", () => {
    const m = mk(JSON.stringify([{ results: [{ email: "a@x.de", added_at: 5, password_hash: "SECRET" }] }]));
    expect(runWhitelist(["list"], m.runner, m)).toBe(0);
    const printed = m.out.mock.calls.flat().join("\n");
    expect(printed).toContain("a@x.de");
    expect(printed).not.toContain("SECRET");
  });
});

describe("admin run", () => {
  it.each(BAD)("rejects %j with exit 1 and no runner call", (v) => {
    const m = mk();
    expect(runAdmin(["grant", v], m.runner, m)).toBe(1);
    expect(m.runner).not.toHaveBeenCalled();
  });
  it("fails for an unknown account", () => {
    const m = mk(JSON.stringify([{ results: [], meta: { changes: 0 } }]));
    expect(runAdmin(["grant", "nobody@x.de"], m.runner, m)).toBe(1);
    expect(m.err).toHaveBeenCalled();
  });
  it("succeeds when a row changed and passes --remote", () => {
    const m = mk(JSON.stringify([{ results: [], meta: { changes: 1 } }]));
    expect(runAdmin(["revoke", "anna@x.de", "--remote"], m.runner, m)).toBe(0);
    expect(m.runner.mock.calls[0]?.[0]).toBe("--remote");
  });
});
