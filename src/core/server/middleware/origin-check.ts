import { createMiddleware } from "hono/factory";
import { ApiError } from "../errors";
import type { AppEnv } from "../types";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const originCheck = createMiddleware<AppEnv>(async (c, next) => {
  if (STATE_CHANGING.has(c.req.method)) {
    const origin = c.req.header("Origin");
    const expected = c.env.APP_ORIGIN;
    // Fail closed: a missing Origin or an unconfigured APP_ORIGIN never passes.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime guard: env may be unset despite the generated type
    if (!origin || !expected || origin !== expected) throw new ApiError(403, "forbidden_origin");
  }
  await next();
});
