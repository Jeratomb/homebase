import type { ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { routePath } from "hono/route";
import { ZodError } from "zod";
import { log } from "../log";
import type { AppEnv } from "./types";

export class ApiError extends Error {
  readonly retryAfterSec: number | undefined;
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503,
    readonly code: string,
    opts?: { retryAfterSec?: number },
  ) {
    super(code);
    this.name = "ApiError";
    this.retryAfterSec = opts?.retryAfterSec;
  }
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ApiError) {
    if (err.retryAfterSec !== undefined) c.header("Retry-After", String(err.retryAfterSec));
    return c.json({ error: err.code }, err.status);
  }
  if (err instanceof ZodError) return c.json({ error: "validation_error" }, 400);
  if (err instanceof HTTPException && err.status < 500) {
    // Never expose err.message.
    const codes: Record<number, string> = { 400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found", 413: "payload_too_large", 415: "unsupported_media_type" };
    return c.json({ error: codes[err.status] ?? "bad_request" }, err.status);
  }
  const requestId = c.get("requestId");
  // Never log err.message/stack: they may contain user data. log() whitelists fields.
  log("error", "unhandled_error", { requestId, route: routePath(c), method: c.req.method, errorName: err.name });
  return c.json({ error: "internal_error", requestId }, 500);
};

export const notFound: NotFoundHandler<AppEnv> = (c) => c.json({ error: "not_found" }, 404);
