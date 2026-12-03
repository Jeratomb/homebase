import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { ModuleEnv, ServerModule } from "@/core/server/types";
import { jsonBody } from "@/core/server/validate";
import { createNoteSchema, updateNoteSchema } from "../fixtures/notes-module/contracts";
import { notesModule } from "../fixtures/notes-module/server";
import { req, seedHousehold, testApp, testSession } from "../helpers";

async function setup() {
  const a = await seedHousehold("A");
  const b = await seedHousehold("B");
  const sA = testSession({ householdId: a });
  const sB = testSession({ householdId: b, userId: "00000000-0000-4000-8000-000000000003" });
  const appA = testApp({ session: sA, modules: [notesModule] });
  const appB = testApp({ session: sB, modules: [notesModule] });
  return { a, b, appA, appB };
}

describe("module registration", () => {
  const mk = (id: string): ServerModule => ({ id, routes: new Hono<ModuleEnv>() });
  const create = (...ids: string[]) => testApp({ modules: ids.map(mk) });

  it.each(["health", "auth", "households"])("rejects reserved id %s", (id) => {
    expect(() => create(id)).toThrow(/reserved/);
  });
  it.each(["a/b", "Notes", "1x", "", "a_b", "a b", "a.b"])("rejects invalid id %j", (id) => {
    expect(() => create(id)).toThrow(/invalid/);
  });
  it("rejects duplicate ids", () => {
    expect(() => create("notes", "notes")).toThrow(/duplicate/);
  });
  it("accepts valid ids", () => {
    expect(() => create("notes", "shopping-list", "a1")).not.toThrow();
  });
});

describe("module system", () => {
  it("module is mounted under /api/<id>", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: { text: "hi" } });
    expect(res.status).toBe(201);
  });

  it("household isolation (H-01)", async () => {
    const { appA, appB } = await setup();
    const created = (await (await req(appA, "POST", "/api/notes", { body: { text: "secret" } })).json()) as {
      id: string;
    };
    const p = `/api/notes/${created.id}`;
    expect((await req(appB, "GET", p)).status).toBe(404);
    expect((await req(appB, "PATCH", p, { body: { text: "hacked" } })).status).toBe(404);
    expect((await req(appB, "DELETE", p)).status).toBe(404);
    const listB = (await (await req(appB, "GET", "/api/notes")).json()) as { id: string }[];
    expect(listB.some((n) => n.id === created.id)).toBe(false);
    const own = await req(appA, "GET", p);
    expect(own.status).toBe(200);
    expect(((await own.json()) as { text: string }).text).toBe("secret");
  });

  it("ignores householdId from body", async () => {
    const { a, b, appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: { text: "x", householdId: b } });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { householdId: string }).householdId).toBe(a);
  });

  it("ignores householdId from query", async () => {
    const { a, b, appA, appB } = await setup();
    await req(appB, "POST", "/api/notes", { body: { text: "b-note" } });
    await req(appA, "POST", "/api/notes", { body: { text: "a-note" } });
    const rows = (await (await req(appA, "GET", `/api/notes?householdId=${b}`)).json()) as {
      householdId: string;
    }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.householdId === a)).toBe(true);
  });

  it("unknown fields are discarded", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: { text: "x", role: "founder" } });
    expect(res.status).toBe(201);
    expect(await res.json()).not.toHaveProperty("role");
  });

  it("validation error returns 400 with field names", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: { text: "" } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "validation_error", fields: ["text"] });
  });

  it("malformed JSON returns 400", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: "{nope" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "validation_error" });
  });

  it("wrong Content-Type returns 415 and does not change the row", async () => {
    const { appA } = await setup();
    const c = (await (await req(appA, "POST", "/api/notes", { body: { text: "orig" } })).json()) as { id: string };
    const p = `/api/notes/${c.id}`;
    const res = await req(appA, "PATCH", p, { body: { text: "changed" }, contentType: "text/plain" });
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: "unsupported_media_type" });
    expect(((await (await req(appA, "GET", p)).json()) as { text: string }).text).toBe("orig");
  });

  it("missing Content-Type returns 415", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", { body: { text: "x" }, contentType: null });
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: "unsupported_media_type" });
  });

  it("application/json with parameters is accepted", async () => {
    const { appA } = await setup();
    const res = await req(appA, "POST", "/api/notes", {
      body: { text: "x" },
      contentType: "Application/JSON; charset=utf-8",
    });
    expect(res.status).toBe(201);
  });

  it("bodyless GET/DELETE without Content-Type work (browser/apiFetch)", async () => {
    const { appA } = await setup();
    const c = (await (await req(appA, "POST", "/api/notes", { body: { text: "n" } })).json()) as { id: string };
    const p = `/api/notes/${c.id}`;
    expect((await req(appA, "GET", p, { contentType: null })).status).toBe(200);
    expect((await req(appA, "GET", "/api/notes/123", { contentType: null })).status).toBe(404);
    expect((await req(appA, "DELETE", p, { contentType: null })).status).toBe(204);
  });

  it("non-uuid id returns 404", async () => {
    const { appA } = await setup();
    const res = await req(appA, "GET", "/api/notes/123");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("DELETE returns 204 with empty body, then 404", async () => {
    const { appA } = await setup();
    const c = (await (await req(appA, "POST", "/api/notes", { body: { text: "d" } })).json()) as { id: string };
    const del = await req(appA, "DELETE", `/api/notes/${c.id}`);
    expect(del.status).toBe(204);
    expect(await del.text()).toBe("");
    expect((await req(appA, "GET", `/api/notes/${c.id}`)).status).toBe(404);
  });

  it("HTTPException maps to its status with a generic body", async () => {
    const routes = new Hono<ModuleEnv>();
    routes.get("/boom", () => {
      throw new HTTPException(400, { message: "leaky detail" });
    });
    const m: ServerModule = { id: "ex", routes };
    const app = testApp({ session: testSession(), modules: [m] });
    const res = await req(app, "GET", "/api/ex/boom");
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "bad_request" });
    expect(text).not.toContain("leaky");
  });

  it("module env hides the raw DB binding (compile-time guard, H-01)", () => {
    const r = new Hono<ModuleEnv>();
    r.get("/", (c) => {
      // @ts-expect-error DB is not part of the module bindings
      void c.env.DB;
      return c.body(null, 204);
    });
    expectTypeOf<ModuleEnv["Bindings"]>().not.toHaveProperty("DB");
  });

  it("validated body is typed from the schema (compile-time guard)", () => {
    const r = new Hono<ModuleEnv>();
    r.post("/", jsonBody(createNoteSchema), (c) => {
      expectTypeOf(c.req.valid("json")).toEqualTypeOf<{ text: string }>();
      return c.body(null, 204);
    });
    r.patch("/", jsonBody(updateNoteSchema), (c) => {
      expectTypeOf(c.req.valid("json")).toEqualTypeOf<{ text?: string | undefined }>();
      return c.body(null, 204);
    });
  });
});
