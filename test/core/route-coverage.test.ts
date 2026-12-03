import { Hono } from "hono";
import { expect, it } from "vitest";
import type { AppEnv, ServerModule } from "@/core/server/types";
import { req, testApp } from "../helpers";

const routes = new Hono<AppEnv>();
routes.get("/", (c) => c.json([]));
routes.get("/:id", (c) => c.json({ id: c.req.param("id") }));
routes.post("/", (c) => c.json({}));
routes.patch("/:id", (c) => c.json({}));
routes.delete("/:id", (c) => c.json({}));
const testModule: ServerModule = { id: "things", routes };

it("every non-public route rejects requests without session", async () => {
  const app = testApp({ session: null, modules: [testModule] });
  const publicRoutes = new Set(["GET /api/health"]);
  const uuid = "00000000-0000-4000-8000-000000000099";
  const targets = app.routes.filter((r) => r.method !== "ALL" && !publicRoutes.has(`${r.method} ${r.path}`));
  expect(targets.length).toBeGreaterThanOrEqual(5);
  for (const r of targets) {
    const res = await req(app, r.method, r.path.replace(/:[^/]+/g, uuid), { body: r.method === "GET" ? undefined : {} });
    expect(res.status, `${r.method} ${r.path}`).toBe(401);
  }
});
