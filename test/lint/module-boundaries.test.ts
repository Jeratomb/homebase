import path from "node:path";
import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import rule from "../../eslint-rules/module-boundaries.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const f = (p: string) => path.resolve(process.cwd(), p);

const tester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

tester.run("module-boundaries", rule, {
  valid: [
    // clientImportsServer: contracts and core client are fine
    { filename: f("src/modules/shopping/client/List.tsx"), code: 'import { a } from "../contracts";' },
    { filename: f("src/modules/shopping/client/List.tsx"), code: 'import { a } from "@/core/client/api";' },
    { filename: f("src/core/ui/Button.tsx"), code: 'import { a } from "react";' },
    // coreImportsModule
    { filename: f("src/core/server/app.ts"), code: 'import { a } from "@/core/db/scoped";' },
    // crossModuleImport: own module and index files are fine
    { filename: f("src/modules/shopping/server.ts"), code: 'import { a } from "./contracts";' },
    { filename: f("src/modules/shopping/server.ts"), code: 'import { a } from "@/modules/shopping/contracts";' },
    { filename: f("src/modules/index.server.ts"), code: 'import { a } from "./shopping/server";' },
    { filename: f("src/modules/index.client.ts"), code: 'import { a } from "@/modules/wishlist/client";' },
    // moduleImportsRawDb: operators, household-table and scoped types are fine
    { filename: f("src/modules/shopping/schema.ts"), code: 'import { eq, sql } from "drizzle-orm";' },
    { filename: f("src/modules/shopping/schema.ts"), code: 'import { householdTable } from "@/core/db/household-table";' },
    { filename: f("src/modules/shopping/server.ts"), code: 'import type { ScopedDb } from "@/core/db/scoped";' },
    { filename: f("src/modules/shopping/schema.ts"), code: 'import { text } from "drizzle-orm/sqlite-core";' },
    // importsAuthCore: server-side core may use auth and mail
    { filename: f("src/core/server/app.ts"), code: 'import { a } from "@/core/auth/session";' },
    { filename: f("src/core/auth/routes.ts"), code: 'import { a } from "@/core/mail/mailer";' },
    // importsAccountTable: auth/db core may use account tables; households and non-account names are fine elsewhere
    { filename: f("src/core/auth/flows.ts"), code: 'import { users, authLimits } from "@/core/db/schema";' },
    { filename: f("src/core/db/scoped.ts"), code: 'import { users } from "./schema";' },
    { filename: f("src/core/server/app.ts"), code: 'import { households } from "@/core/db/schema";' },
    { filename: f("scripts/whitelist.mjs"), code: 'import { whitelist } from "../src/core/db/schema";' },
    { filename: f("test/core/auth/login.test.ts"), code: 'import { users } from "@/core/db/schema";' },
    // test code is not this rule's business (config excludes it), but non-src files are ignored
    { filename: f("test/fixtures/notes-module/server.ts"), code: 'import { a } from "@/core/db/client";' },
  ],
  invalid: [
    // alias paths containing ".." must be normalized
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { a } from "@/core/db/../db/client";',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/core/client/api.ts"),
      code: 'import { a } from "@/core/client/../db/scoped";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/core/ui/X.tsx"),
      code: 'import { a } from "@/core/ui/../server/app";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { a } from "@/modules/shopping/../wishlist/server";',
      errors: [{ messageId: "crossModuleImport" }],
    },
    // other import forms
    {
      filename: f("src/modules/shopping/server.ts"),
      code: "const m = import(`@/core/db/client`);",
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'const m = require("@/core/db/client");',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import m = require("@/core/db/client");',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    // import type is flagged on purpose: layers stay decoupled even for types
    {
      filename: f("src/core/ui/X.tsx"),
      code: 'import type { A } from "@/core/db/scoped";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    // clientImportsServer, relative + alias + extension + export-from + dynamic import
    {
      filename: f("src/modules/shopping/client/List.tsx"),
      code: 'import { a } from "../schema";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/modules/shopping/client/List.tsx"),
      code: 'import { a } from "../schema.ts";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/modules/shopping/client/List.tsx"),
      code: 'import { a } from "../server";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/core/ui/Button.tsx"),
      code: 'import { a } from "@/core/db/scoped";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/core/client/api.ts"),
      code: 'export { a } from "@/core/server/app";',
      errors: [{ messageId: "clientImportsServer" }],
    },
    {
      filename: f("src/core/client/api.ts"),
      code: 'const m = import("@/core/storage/r2");',
      errors: [{ messageId: "clientImportsServer" }],
    },
    // coreImportsModule
    {
      filename: f("src/core/server/app.ts"),
      code: 'import { a } from "@/modules/shopping/contracts";',
      errors: [{ messageId: "coreImportsModule" }],
    },
    {
      filename: f("src/core/db/schema.ts"),
      code: 'import { a } from "../../modules/index.server";',
      errors: [{ messageId: "coreImportsModule" }],
    },
    // crossModuleImport
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { a } from "@/modules/wishlist/contracts";',
      errors: [{ messageId: "crossModuleImport" }],
    },
    {
      filename: f("src/modules/shopping/client/List.tsx"),
      code: 'import { a } from "../../wishlist/contracts";',
      errors: [{ messageId: "crossModuleImport" }],
    },
    // importsAccountTable (account tables are not household-scoped)
    ...[
      'import { users } from "@/core/db/schema";',
      'import { households, sessions } from "@/core/db/schema";',
      'import { passkeys as p } from "@/core/db/schema";',
      'import type { authFlows } from "@/core/db/schema";',
      'import * as schema from "@/core/db/schema";',
      'export { webauthnChallenges } from "@/core/db/schema";',
      'export * from "@/core/db/schema";',
      'const m = import("@/core/db/schema");',
    ].map((code) => ({ filename: f("src/core/server/app.ts"), code, errors: [{ messageId: "importsAccountTable" }] })),
    ...["passwordResets", "whitelist", "authLimits"].map((name) => ({
      filename: f("src/core/server/worker-hooks.ts"),
      code: `import { ${name} } from "../db/schema";`,
      errors: [{ messageId: "importsAccountTable" }],
    })),
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { users } from "@/core/db/schema";',
      errors: [{ messageId: "importsAccountTable" }],
    },
    // importsAuthCore (security register H-01)
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { a } from "@/core/auth/session";',
      errors: [{ messageId: "importsAuthCore" }],
    },
    {
      filename: f("src/modules/shopping/client/List.tsx"),
      code: 'import { a } from "@/core/mail/mailer";',
      errors: [{ messageId: "importsAuthCore" }],
    },
    {
      filename: f("src/core/client/api.ts"),
      code: 'import { a } from "@/core/auth/session";',
      errors: [{ messageId: "importsAuthCore" }],
    },
    {
      filename: f("src/core/client/auth/LoginPage.tsx"),
      code: 'import { a } from "../../auth/password";',
      errors: [{ messageId: "importsAuthCore" }],
    },
    {
      filename: f("src/core/ui/X.tsx"),
      code: 'import { a } from "@/core/mail";',
      errors: [{ messageId: "importsAuthCore" }],
    },
    // moduleImportsRawDb
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { getDb } from "@/core/db/client";',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { getDb } from "@/core/db/client.ts";',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { getDb } from "../../core/db/client";',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    {
      filename: f("src/modules/shopping/server.ts"),
      code: 'import { drizzle } from "drizzle-orm/d1";',
      errors: [{ messageId: "moduleImportsRawDb" }],
    },
    ...["drizzle-orm/d1/driver", "drizzle-orm/sqlite-proxy", "drizzle-orm/libsql", "drizzle-orm/libsql/driver"].map(
      (spec) => ({
        filename: f("src/modules/shopping/server.ts"),
        code: `import { drizzle } from "${spec}";`,
        errors: [{ messageId: "moduleImportsRawDb" as const }],
      }),
    ),
  ],
});
