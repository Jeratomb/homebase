import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../types";

export const MAX_BODY_BYTES = 100 * 1024;

export const limitBody = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) => c.json({ error: "payload_too_large" }, 413),
});
