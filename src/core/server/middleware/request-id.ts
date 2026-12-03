import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../types";

export const requestId = createMiddleware<AppEnv>(async (c, next) => {
  const id = crypto.randomUUID();
  c.set("requestId", id);
  await next();
  // Set after next() so it also applies to raw Response objects returned by handlers.
  c.header("X-Request-Id", id);
});
