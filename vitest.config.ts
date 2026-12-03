import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        resolve: { alias },
        plugins: [
          cloudflareTest(async () => {
            const migrations = [
              ...(await readD1Migrations("./migrations")),
              ...(await readD1Migrations("./test/fixtures/migrations")),
            ];
            return {
              wrangler: { configPath: "./wrangler.jsonc" },
              miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
            };
          }),
        ],
        test: {
          name: "worker",
          include: ["test/**/*.test.ts"],
          exclude: ["test/lint/**", "test/config/**"],
          setupFiles: ["./test/setup.worker.ts"],
        },
      },
      {
        resolve: { alias },
        plugins: [react()],
        test: {
          name: "client",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          setupFiles: ["./src/test-setup.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "node",
          environment: "node",
          include: ["test/lint/**/*.test.ts", "test/config/**/*.test.ts"],
        },
      },
    ],
  },
});
