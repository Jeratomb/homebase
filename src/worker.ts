import { createApp } from "@/core/server/app";

export default { fetch: createApp().fetch } satisfies ExportedHandler<Env>;
