import react from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import moduleBoundaries from "./eslint-rules/module-boundaries.js";

const SQL_RAW = "sql.raw is forbidden (security register I-01): use parameterized sql`` templates.";
const HTML = "dangerouslySetInnerHTML is forbidden (security register F-01): render text via React.";
const restrictedSyntax = [
  "error",
  { selector: "MemberExpression[object.name='sql'][property.name='raw']", message: SQL_RAW },
  { selector: "MemberExpression[object.name='sql'][property.value='raw']", message: SQL_RAW },
  { selector: "MemberExpression[object.property.name='sql'][property.name='raw']", message: SQL_RAW },
  { selector: "MemberExpression[object.property.name='sql'][property.value='raw']", message: SQL_RAW },
  {
    selector: "VariableDeclarator[init.name='sql'] > ObjectPattern > Property[key.name='raw']",
    message: SQL_RAW,
  },
  {
    selector: "VariableDeclarator[init.property.name='sql'] > ObjectPattern > Property[key.name='raw']",
    message: SQL_RAW,
  },
  {
    selector: "ImportSpecifier[imported.name='sql'][local.name!='sql']",
    message: "Aliasing the drizzle `sql` import is forbidden (it hides sql.raw, security register I-01).",
  },
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: HTML },
  { selector: "Property[key.name='dangerouslySetInnerHTML']", message: HTML },
  { selector: "Property[key.value='dangerouslySetInnerHTML']", message: HTML },
  {
    selector: "CallExpression[callee.type='MemberExpression'][callee.object.type='MetaProperty'][callee.property.name='glob']",
    message: "import.meta.glob is forbidden: it bypasses the module-boundaries rule.",
  },
];

const MODULE_DB =
  "Modules must not touch the raw D1 binding (security register H-01): use c.get(\"db\") (ScopedDb), which always filters by household.";
const moduleRestrictedSyntax = [
  ...restrictedSyntax,
  { selector: "MemberExpression[property.name='DB']", message: MODULE_DB },
  { selector: "MemberExpression[property.value='DB']", message: MODULE_DB },
  { selector: "ObjectPattern > Property[key.name='DB']", message: MODULE_DB },
  { selector: "ObjectPattern > Property[key.value='DB']", message: MODULE_DB },
  { selector: "ImportDeclaration[source.value='cloudflare:workers']", message: MODULE_DB },
];

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      ".wrangler/**",
      "node_modules/**",
      "coverage/**",
      "graphify-out/**",
      "worker-configuration.d.ts",
      "**/*.d.ts",
      "test/lint/fixtures/**",
    ],
  },
  // Source: strict, type-checked.
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.worker.json", "./tsconfig.client.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // Tests and tooling: non-type-checked recommended set (tests span 3 tsconfigs).
  {
    files: ["test/**/*.{ts,tsx}", "*.{ts,js}", "eslint-rules/**/*.js", "scripts/**/*.mjs"],
    extends: [...tseslint.configs.recommended],
  },
  {
    files: ["src/**/*.{ts,tsx}", "test/**/*.{ts,tsx}"],
    plugins: { "react-hooks": react },
    rules: { ...react.configs.recommended.rules },
  },
  // Security + architecture rules: every linted file.
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    rules: { "no-restricted-syntax": restrictedSyntax },
  },
  // Modules: same rules plus no raw DB binding (a later config replaces the rule, so it repeats the base list).
  {
    files: ["**/src/modules/**/*.{ts,tsx}"],
    rules: { "no-restricted-syntax": moduleRestrictedSyntax },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { local: { rules: { "module-boundaries": moduleBoundaries } } },
    rules: { "local/module-boundaries": "error" },
  },
);
