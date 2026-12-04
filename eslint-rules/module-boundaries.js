// @ts-check
import path from "node:path";

const CODE_EXT = /\.(?:[cm]?[jt]sx?)$/;

/** Repo-relative POSIX path without extension and without trailing /index. */
function normalize(p) {
  let n = p.split(path.sep).join("/").replace(CODE_EXT, "");
  n = n.replace(/\/index$/, "");
  return n;
}

const CLIENT_FILE = [/^src\/core\/client(?:\/|$)/, /^src\/core\/ui(?:\/|$)/, /^src\/modules\/[^/]+\/client(?:\/|$)/];
const SERVER_TARGET = [
  /^src\/core\/db(?:\/|$)/,
  /^src\/core\/server(?:\/|$)/,
  /^src\/core\/storage(?:\/|$)/,
  /^src\/modules\/[^/]+\/schema$/,
  /^src\/modules\/[^/]+\/server(?:\/|$)/,
];
// Account tables and mail are server-core internals (security register H-01).
const AUTH_TARGET = [/^src\/core\/auth(?:\/|$)/, /^src\/core\/mail(?:\/|$)/];
// Account tables are not household-scoped: only auth/db core (and scripts/tests, outside src) may import them.
const SCHEMA = "src/core/db/schema";
const ACCOUNT_TABLES = new Set(["users", "sessions", "passkeys", "authFlows", "webauthnChallenges", "passwordResets", "whitelist", "authLimits"]);
const ACCOUNT_TABLE_ALLOWED = [/^src\/core\/auth(?:\/|$)/, /^src\/core\/db(?:\/|$)/];
const MODULE_OWNER = /^src\/modules\/([^/]+)(?:\/|$)/;
const MODULE_INDEX = /^src\/modules\/index\.(?:server|client)$/;
const RAW_DB = [/^src\/core\/db\/client$/, /^drizzle-orm\/(?:d1|sqlite-proxy|libsql)(?:\/|$)/];

/** @type {import("eslint").Rule.RuleModule} */
const rule = {
  meta: {
    type: "problem",
    schema: [],
    docs: { description: "Enforce layer and module import boundaries" },
    messages: {
      clientImportsServer: "Client/UI code must not import server, DB or storage code ({{target}}).",
      coreImportsModule: "Core must not depend on feature modules ({{target}}).",
      crossModuleImport: "Modules must not import other modules ({{target}}); go through core contracts.",
      importsAuthCore: "Modules and client code must not import core auth/mail ({{target}}); account data is not household-scoped (security register H-01).",
      importsAccountTable:
        "Only src/core/auth and src/core/db may import account tables from the schema ({{target}}); they are not household-scoped.",
      moduleImportsRawDb: "Modules must use the scoped DB (c.get(\"db\")), not the raw DB client ({{target}}).",
    },
  },
  create(context) {
    const root = context.cwd;
    const file = normalize(path.relative(root, context.filename));
    if (file.startsWith("..") || path.isAbsolute(file)) return {};
    const fileDir = path.dirname(context.filename);
    const owner = MODULE_OWNER.exec(file)?.[1];
    const isIndex = MODULE_INDEX.test(file);
    const accountTablesForbidden = file.startsWith("src/") && !ACCOUNT_TABLE_ALLOWED.some((r) => r.test(file));

    /** @param {string} spec */
    function resolve(spec) {
      if (spec.startsWith("@/")) return normalize(path.posix.normalize(`src/${spec.slice(2)}`));
      if (spec.startsWith(".")) return normalize(path.relative(root, path.resolve(fileDir, spec)));
      return spec;
    }

    /**
     * @param {import("estree").Node} node @param {string} spec
     * @param {string[] | null} names imported names; null = whole module (namespace, export *, dynamic)
     */
    function check(node, spec, names = null) {
      const target = resolve(spec);
      if (accountTablesForbidden && target === SCHEMA && (names === null || names.some((n) => ACCOUNT_TABLES.has(n)))) {
        context.report({ node, messageId: "importsAccountTable", data: { target: spec } });
        return;
      }
      /** @type {string | undefined} */
      let messageId;
      if ((owner !== undefined || CLIENT_FILE.some((r) => r.test(file))) && AUTH_TARGET.some((r) => r.test(target))) {
        messageId = "importsAuthCore";
      } else if (CLIENT_FILE.some((r) => r.test(file)) && SERVER_TARGET.some((r) => r.test(target))) {
        messageId = "clientImportsServer";
      } else if (file.startsWith("src/core/") && target.startsWith("src/modules")) {
        messageId = "coreImportsModule";
      } else if (owner !== undefined && !isIndex) {
        const targetOwner = MODULE_OWNER.exec(target)?.[1];
        if (targetOwner !== undefined && targetOwner !== owner) messageId = "crossModuleImport";
      }
      if (messageId === undefined && file.startsWith("src/modules/") && RAW_DB.some((r) => r.test(target))) {
        messageId = "moduleImportsRawDb";
      }
      if (messageId) context.report({ node, messageId, data: { target: spec } });
    }

    /** @param {any} s import/export specifier; returns the name taken from the source module */
    const sourceName = (s) => {
      const n = s.type === "ImportSpecifier" ? s.imported : s.type === "ExportSpecifier" ? s.local : undefined;
      if (s.type === "ImportDefaultSpecifier") return "default";
      if (!n) return undefined; // namespace specifier
      return n.type === "Identifier" ? n.name : String(n.value);
    };
    /** @param {any} node */
    const fromSource = (node) => {
      if (!node.source || typeof node.source.value !== "string") return;
      /** @type {string[] | null} */
      let names = null;
      if (node.type !== "ExportAllDeclaration") {
        const mapped = (node.specifiers ?? []).map(sourceName);
        names = mapped.includes(undefined) ? null : /** @type {string[]} */ (mapped);
      }
      check(node, node.source.value, names);
    };
    /** @param {any} expr string literal or substitution-free template literal */
    const literalValue = (expr) => {
      if (expr?.type === "Literal" && typeof expr.value === "string") return expr.value;
      if (expr?.type === "TemplateLiteral" && expr.expressions.length === 0) return expr.quasis[0]?.value.cooked ?? undefined;
      return undefined;
    };
    // Inherent limit: checking is per file, so a re-export chain through an allowed
    // file (or a computed specifier) is not visible. import.meta.glob is banned
    // separately via no-restricted-syntax.
    return {
      ImportDeclaration: fromSource,
      TSImportEqualsDeclaration(node) {
        const ref = /** @type {any} */ (node).moduleReference;
        if (ref.type === "TSExternalModuleReference") {
          const v = literalValue(ref.expression);
          if (v !== undefined) check(node, v);
        }
      },
      CallExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "require") {
          const v = literalValue(node.arguments[0]);
          if (v !== undefined) check(node, v);
        }
      },
      ExportNamedDeclaration: fromSource,
      ExportAllDeclaration: fromSource,
      ImportExpression(node) {
        const v = literalValue(node.source);
        if (v !== undefined) check(node, v);
      },
    };
  },
};

export default rule;
