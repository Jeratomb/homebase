import { createMiddleware } from "hono/factory";
import { ApiError } from "../errors";
import type { AppEnv } from "../types";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const originCheck = createMiddleware<AppEnv>(async (c, next) => {
  if (STATE_CHANGING.has(c.req.method) && c.req.header("Origin") !== c.env.APP_ORIGIN) {
    throw new ApiError(403, "forbidden_origin");
  }
  await next();
});
