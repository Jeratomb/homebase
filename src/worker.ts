import { createApp } from "@/core/server/app";
import { serverModules } from "@/modules/index.server";

export default {
  fetch: createApp({ modules: serverModules, resolveSession: () => Promise.resolve(null) }).fetch,
} satisfies ExportedHandler<Env>;
