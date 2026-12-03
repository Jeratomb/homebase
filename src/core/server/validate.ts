import { zValidator } from "@hono/zod-validator";
import type { MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { AppEnv } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates the JSON body. Wrong Content-Type -> 415 `{ error: "unsupported_media_type" }`. Failure -> 400 `{ error: "validation_error", fields }`
 * (dotted paths only, never values). Unknown keys are stripped by Zod's default.
 */
export function jsonBody<S extends z.ZodType>(
  schema: S,
): MiddlewareHandler<AppEnv, string, { in: { json: z.input<S> }; out: { json: z.output<S> } }> {
  const validator = zValidator("json", schema, (result, c) => {
    if (!result.success) {
      const fields = [...new Set(result.error.issues.map((i) => i.path.map(String).join(".")))];
      return c.json({ error: "validation_error", fields }, 400);
    }
  });
  return async (c, next) => {
    // The validator treats any other Content-Type as an empty body, which would turn a
    // mistyped request into a silent no-op. Reject it explicitly.
    const type = c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (type !== "application/json") return c.json({ error: "unsupported_media_type" }, 415);
    // Malformed JSON must be a clean 400, not a thrown HTTPException.
    try {
      await c.req.raw.clone().json();
    } catch {
      return c.json({ error: "validation_error", fields: [] as string[] }, 400);
    }
    return validator(c as never, next);
  };
}

/** `:id` must be a UUID; otherwise 404 so ids cannot be probed. */
export function idParam(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    // The validator treats any other Content-Type as an empty body, which would turn a
    // mistyped request into a silent no-op. Reject it explicitly.
    const type = c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (type !== "application/json") return c.json({ error: "unsupported_media_type" }, 415);
    if (!UUID.test(c.req.param("id") ?? "")) return c.json({ error: "not_found" }, 404);
    await next();
  };
}
