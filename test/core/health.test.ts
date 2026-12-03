import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("GET /api/health returns ok", async () => {
  const res = await exports.default.fetch("http://localhost/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

it("HEAD /api/health is public like GET", async () => {
  const res = await exports.default.fetch("http://localhost/api/health", { method: "HEAD" });
  expect(res.status).toBe(200);
});
