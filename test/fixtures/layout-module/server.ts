import { Hono } from "hono";
import type { ModuleEnv, ServerModule } from "@/core/server/types";
import { layoutSchema } from "./contracts";
import { layoutRows } from "./schema";

// Worker-only globals: compiling this in the client project fails on `Env`/`D1Database`.
export const bindingsProbe = (env: Env): D1Database => env.DB;

const routes = new Hono<ModuleEnv>();
routes.get("/", async (c) => c.json(await c.get("db").findMany(layoutRows)));
export const layoutModule: ServerModule = { id: "layout", routes };
export { layoutSchema };
