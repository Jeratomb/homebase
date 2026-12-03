import type { ErrorHandler, NotFoundHandler } from "hono";
import { ZodError } from "zod";
import type { AppEnv } from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 429,
    readonly code: string,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export const onError: ErrorHandler<AppEnv> = (err, c) => {
  if (err instanceof ApiError) return c.json({ error: err.code }, err.status);
  if (err instanceof ZodError) return c.json({ error: "validation_error" }, 400);
  const requestId = c.get("requestId");
  // Never log err.message: it may contain user data. Replaced by log() in Task 7.
  console.error(JSON.stringify({ level: "error", requestId, err: err.name }));
  return c.json({ error: "internal_error", requestId }, 500);
};

export const notFound: NotFoundHandler<AppEnv> = (c) => c.json({ error: "not_found" }, 404);
