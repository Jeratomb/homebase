import { cleanupAuth } from "@/core/auth/cleanup";
import { createDeps } from "@/core/auth/deps";
import { authPublicRoutes, createAuthRoutes } from "@/core/auth/routes";
import { resolveSession } from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import { log } from "@/core/log";
import { createApp } from "@/core/server/app";
import { serverModules } from "@/modules/index.server";

export default {
  fetch: createApp({
    modules: serverModules,
    resolveSession,
    publicRoutes: authPublicRoutes,
    authRoutes: createAuthRoutes(createDeps),
  }).fetch,
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      cleanupAuth(getDb(env.DB), Date.now()).then(
        ({ deleted }) => {
          log("info", "auth_cleanup", { count: deleted });
        },
        (e: unknown) => {
          log("error", "auth_cleanup_failed", { errorName: e instanceof Error ? e.name : "Error" });
        },
      ),
    );
  },
} satisfies ExportedHandler<Env>;
