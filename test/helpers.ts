import type { Mailer, MailMessage } from "@/core/mail/types";
import { env } from "cloudflare:workers";
import type { Hono } from "hono";
import { getDb } from "@/core/db/client";
import { households } from "@/core/db/schema";
import { createApp } from "@/core/server/app";
import type { AppEnv, HouseholdSession, ServerModule, Session } from "@/core/server/types";

export function testSession(overrides: Partial<HouseholdSession> = {}): HouseholdSession {
  return {
    sessionId: "00000000-0000-4000-8000-0000000000aa",
    elevatedUntil: 0,
    userId: "00000000-0000-4000-8000-000000000001",
    householdId: "00000000-0000-4000-8000-000000000002",
    role: "founder",
    isSystemAdmin: false,
    ...overrides,
  };
}

export function testApp(opts: { session?: Session | null; modules?: ServerModule[] } = {}): Hono<AppEnv> {
  const session = opts.session ?? null;
  return createApp({ modules: opts.modules ?? [], resolveSession: async () => session });
}

export function req(
  app: Hono<AppEnv>,
  method: string,
  path: string,
  init: { body?: unknown; origin?: string | null; contentType?: string | null } = {},
): Promise<Response> {
  const headers = new Headers();
  const contentType = init.contentType === undefined ? "application/json" : init.contentType;
  if (contentType !== null) headers.set("Content-Type", contentType);
  const origin = init.origin === undefined ? "http://localhost:5173" : init.origin;
  if (origin !== null) headers.set("Origin", origin);
  const body =
    init.body === undefined ? undefined : typeof init.body === "string" ? init.body : JSON.stringify(init.body);
  return Promise.resolve(app.request("http://localhost" + path, { method, headers, body }, env));
}

export async function seedHousehold(name = "Test Household"): Promise<string> {
  const id = crypto.randomUUID();
  await getDb(env.DB).insert(households).values({ id, name, createdAt: Date.now() });
  return id;
}

export class FakeMailer implements Mailer {
  sent: MailMessage[] = [];
  /** When true, the next send() rejects (and the flag resets); the message is not recorded. */
  failNext = false;

  async send(msg: MailMessage): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("fake_mail_failure");
    }
    this.sent.push(msg);
  }

  lastCode(to: string): string | undefined {
    for (const m of [...this.sent].reverse()) {
      if (m.to !== to) continue;
      const hit = m.text.match(/\b\d{6}\b/);
      if (hit) return hit[0];
    }
    return undefined;
  }

  lastLink(to: string): string | undefined {
    for (const m of [...this.sent].reverse()) {
      if (m.to !== to) continue;
      const hit = m.text.match(/https?:\/\/\S+/);
      if (hit) return hit[0];
    }
    return undefined;
  }
}
