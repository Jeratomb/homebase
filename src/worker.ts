import { Hono } from "hono";
import { resolveSession } from "@/core/auth/session";
import { createApp } from "@/core/server/app";
import type { AppEnv } from "@/core/server/types";
import { serverModules } from "@/modules/index.server";

export default {
  // Auth routes arrive with Task 7 (createAuthRoutes); empty until then.
  fetch: createApp({ modules: serverModules, resolveSession, authRoutes: new Hono<AppEnv>() }).fetch,
} satisfies ExportedHandler<Env>;
