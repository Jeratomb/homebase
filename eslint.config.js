import react from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import moduleBoundaries from "./eslint-rules/module-boundaries.js";

const restrictedSyntax = [
  "error",
  {
    selector: "MemberExpression[object.name='sql'][property.name='raw']",
    message: "sql.raw is forbidden (security register I-01): use parameterized sql`` templates.",
  },
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: "dangerouslySetInnerHTML is forbidden (security register F-01): render text via React.",
  },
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
    files: ["test/**/*.{ts,tsx}", "*.{ts,js}", "eslint-rules/**/*.js"],
    extends: [...tseslint.configs.recommended],
  },
  {
    files: ["src/**/*.{ts,tsx}", "test/**/*.{ts,tsx}"],
    plugins: { "react-hooks": react },
    rules: { ...react.configs.recommended.rules },
  },
  // Security + architecture rules: every linted file.
  {
    files: ["**/*.{ts,tsx,js}"],
    rules: { "no-restricted-syntax": restrictedSyntax },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["test/**", "eslint-rules/**"],
    plugins: { local: { rules: { "module-boundaries": moduleBoundaries } } },
    rules: { "local/module-boundaries": "error" },
  },
);
