import { createDeps } from "@/core/auth/deps";
import { authPublicRoutes, createAuthRoutes } from "@/core/auth/routes";
import { resolveSession } from "@/core/auth/session";
import { createApp } from "@/core/server/app";
import { serverModules } from "@/modules/index.server";

export default {
  fetch: createApp({
    modules: serverModules,
    resolveSession,
    publicRoutes: authPublicRoutes,
    authRoutes: createAuthRoutes(createDeps),
  }).fetch,
} satisfies ExportedHandler<Env>;
