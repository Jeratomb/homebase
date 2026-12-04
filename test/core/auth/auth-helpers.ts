import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import type { Hono } from "hono";
import { expect, vi } from "vitest";
import type { AuthDeps } from "@/core/auth/deps";
import { hashPassword } from "@/core/auth/crypto";
import { authPublicRoutes, createAuthRoutes } from "@/core/auth/routes";
import { resolveSession } from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import { users, whitelist } from "@/core/db/schema";
import { createApp } from "@/core/server/app";
import type { AppEnv } from "@/core/server/types";
import { FakeMailer } from "../../helpers";

export const PASSWORD = "correct horse battery staple";

export type TestDeps = AuthDeps & {
  mailer: FakeMailer;
  turnstileOk: boolean;
  pwned: boolean | null;
  /** Clock offset in ms added to the real time. */
  offset: number;
};

export function setup(): { app: Hono<AppEnv>; deps: TestDeps } {
  const deps: TestDeps = {
    mailer: new FakeMailer(),
    turnstileOk: true,
    pwned: false,
    offset: 0,
    verifyTurnstile: async () => deps.turnstileOk,
    isPwned: async () => deps.pwned,
    now: () => Date.now() + deps.offset,
  };
  const app = createApp({
    modules: [],
    resolveSession,
    publicRoutes: authPublicRoutes,
    authRoutes: createAuthRoutes(() => deps),
  });
  return { app, deps };
}

/** Sends a request with a fresh client IP (RL_LOGIN is 5/min per IP) and flushes waitUntil work. */
export async function call(
  app: Hono<AppEnv>,
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string; userAgent?: string } = {},
): Promise<Response> {
  const headers = new Headers({ Origin: "http://localhost:5173", "CF-Connecting-IP": crypto.randomUUID() });
  if (opts.body !== undefined) headers.set("Content-Type", "application/json");
  if (opts.cookie) headers.set("Cookie", opts.cookie);
  if (opts.userAgent) headers.set("User-Agent", opts.userAgent);
  const ctx = createExecutionContext();
  const res = await app.request(
    "http://localhost/api/auth/" + path,
    { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) },
    env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

export function sessionCookie(res: Response): string | undefined {
  const m = /__Host-session=([A-Za-z0-9_-]{43})/.exec(res.headers.get("Set-Cookie") ?? "");
  return m ? `__Host-session=${m[1]}` : undefined;
}

/** Unique fake address per call. */
export function email(prefix = "user"): string {
  return `${prefix}.${crypto.randomUUID().slice(0, 8)}@example.com`;
}

export async function allow(addr: string): Promise<void> {
  await getDb(env.DB).insert(whitelist).values({ email: addr.toLowerCase(), addedAt: Date.now() });
}

export async function seedAccount(addr: string, opts: { passwordHash?: string } = {}): Promise<string> {
  const id = crypto.randomUUID();
  await getDb(env.DB)
    .insert(users)
    .values({
      id,
      email: addr.toLowerCase(),
      passwordHash: opts.passwordHash ?? (await hashPassword(PASSWORD, env.PASSWORD_PEPPER)),
      createdAt: Date.now(),
      passwordChangedAt: Date.now(),
    });
  return id;
}

/** Spies on console.* (calls pass through); returns a reader for everything logged so far. */
export function watchLogs(): () => string {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m));
  return () => spies.flatMap((s) => s.mock.calls.map((args) => args.map(String).join(" "))).join("\n");
}

/** Asserts that logs contain no e-mail address and no 6-digit code. */
export function assertCleanLogs(text: string): void {
  expect(text).not.toMatch(/@/);
  expect(text).not.toMatch(/\b\d{6}\b/);
}

/** Full password + mail-code login; returns the session cookie (session is elevated for 10 min). */
export async function loginCookie(
  app: Hono<AppEnv>,
  deps: TestDeps,
  addr: string,
  userAgent?: string,
): Promise<string> {
  const start = await call(app, "POST", "login/password", { body: { email: addr, password: PASSWORD, turnstileToken: "t" } });
  const { flowId } = await start.json<{ flowId: string }>();
  const res = await call(app, "POST", "login/verify", { body: { flowId, code: deps.mailer.lastCode(addr) }, userAgent });
  const cookie = sessionCookie(res);
  if (!cookie) throw new Error("login failed");
  return cookie;
}
