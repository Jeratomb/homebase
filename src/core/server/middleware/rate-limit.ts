import type { Context, MiddlewareHandler } from "hono";
import { ApiError } from "../errors";
import type { AppEnv } from "../types";

/** Returns the limiter key, or null to skip limiting for this request. */
export type LimiterKey = (c: Context<AppEnv>) => string | null;

export function rateLimit(
  pick: (env: Env) => RateLimit,
  key: LimiterKey,
  retryAfterSec = 60,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const k = key(c);
    if (k !== null) {
      const { success } = await pick(c.env).limit({ key: k });
      if (!success) throw new ApiError(429, "rate_limited", { retryAfterSec });
    }
    await next();
  };
}

/** Never log the result (IP is personal data). */
export function clientIp(c: Context<AppEnv>): string {
  return c.req.header("CF-Connecting-IP") ?? "unknown";
}
