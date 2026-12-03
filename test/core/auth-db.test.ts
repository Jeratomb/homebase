import { Hono } from "hono";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createApp } from "@/core/server/app";
import type { ModuleEnv } from "@/core/server/types";
import { notes } from "../fixtures/notes-module/schema";
import { req, seedHousehold, testSession } from "../helpers";

function build(session: ReturnType<typeof testSession> | null) {
  const routes = new Hono<ModuleEnv>();
  routes.get("/scope", (c) => c.json({ householdId: c.get("db").householdId }));
  routes.post("/note", async (c) => c.json(await c.get("db").insert(notes, { text: "n" })));
  routes.get("/pub", (c) => c.json({ hasDb: c.get("db") !== undefined }));
  return createApp({
    modules: [{ id: "t", routes }],
    resolveSession: async () => session,
    publicRoutes: [{ method: "GET", path: "/t/pub" }],
  });
}

describe("auth sets scoped db", () => {
  it("authenticated request gets db scoped to session household", async () => {
    const householdId = await seedHousehold();
    const app = build(testSession({ householdId }));
    const res = await req(app, "GET", "/api/t/scope");
    expect(await res.json()).toEqual({ householdId });
    const created = (await (await req(app, "POST", "/api/t/note")).json()) as { id: string; householdId: string };
    expect(created.householdId).toBe(householdId);
    const stored = await env.DB.prepare("SELECT household_id FROM test_notes WHERE id = ?")
      .bind(created.id)
      .first<{ household_id: string }>();
    expect(stored?.household_id).toBe(householdId);
  });

  it("public route has no db", async () => {
    const res = await req(build(null), "GET", "/api/t/pub");
    expect(await res.json()).toEqual({ hasDb: false });
  });
});
