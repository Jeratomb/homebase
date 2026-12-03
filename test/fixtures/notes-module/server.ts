import { Hono } from "hono";
import type { AppEnv, ServerModule } from "@/core/server/types";
import { idParam, jsonBody } from "@/core/server/validate";
import { createNoteSchema, updateNoteSchema } from "./contracts";
import { notes } from "./schema";

/** Reference pattern for every module: only c.get("db") and c.get("session"). */
const routes = new Hono<AppEnv>();

routes.get("/", async (c) => c.json(await c.get("db").findMany(notes)));

routes.post("/", jsonBody(createNoteSchema), async (c) => {
  const body = c.req.valid("json" as never) as { text: string };
  return c.json(await c.get("db").insert(notes, { text: body.text }), 201);
});

routes.get("/:id", idParam(), async (c) => {
  const row = await c.get("db").findById(notes, c.req.param("id"));
  return row ? c.json(row) : c.json({ error: "not_found" }, 404);
});

routes.patch("/:id", idParam(), jsonBody(updateNoteSchema), async (c) => {
  const body = c.req.valid("json" as never) as { text?: string };
  const row = await c.get("db").update(notes, c.req.param("id"), body);
  return row ? c.json(row) : c.json({ error: "not_found" }, 404);
});

routes.delete("/:id", idParam(), async (c) => {
  const ok = await c.get("db").remove(notes, c.req.param("id"));
  return ok ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
});

export const notesModule: ServerModule = { id: "notes", routes };
