import { expect, it } from "vitest";
import { notesModule } from "../fixtures/notes-module/server";
import { req, testApp } from "../helpers";

it("every non-public route rejects requests without session", async () => {
  const app = testApp({ session: null, modules: [notesModule] });
  const publicRoutes = new Set(["GET /api/health"]);
  const uuid = "00000000-0000-4000-8000-000000000099";
  const targets = app.routes.filter((r) => r.method !== "ALL" && !publicRoutes.has(`${r.method} ${r.path}`));
  expect(targets.length).toBeGreaterThanOrEqual(5);
  for (const r of targets) {
    const res = await req(app, r.method, r.path.replace(/:[^/]+/g, uuid), { body: r.method === "GET" ? undefined : {} });
    expect(res.status, `${r.method} ${r.path}`).toBe(401);
  }
});
