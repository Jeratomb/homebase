import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { getDb } from "@/core/db/client";
import { authFlows, users, whitelist } from "@/core/db/schema";
import { log } from "@/core/log";
import { mailTemplates } from "@/core/mail/templates";
import type { MailMessage } from "@/core/mail/types";
import { ApiError } from "@/core/server/errors";
import { constantTimeEqual, generateCode, hashPassword, isTokenFormat, randomToken, sha256Hex, verifyPassword } from "./crypto";
import type { AuthDeps } from "./deps";
import { deviceLabel } from "./device";
import { clearLoginFailures, checkLoginLock, globalMailExhausted, recordLoginFailure, takeMailQuota } from "./limits";
import { createSession } from "./session";

/*
 * Code flows (register / login; elevate follows in Task 9). Rules (spec 4.3, security design A-03):
 * - flowId = randomToken(), stored only as SHA-256 hex; the code only as SHA-256 hex.
 * - 10 min lifetime, at most 5 guesses (every verify consumes one attempt atomically BEFORE comparing,
 *   so concurrent guesses cannot exceed the budget), single use (row deleted on success; the delete's
 *   RETURNING decides the winner when the same code is submitted twice concurrently).
 * - Mails are returned to the route, which sends them via waitUntil after the response is computed.
 * - Nothing here logs an e-mail address, code, token or password.
 */

const FLOW_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
export const PASSWORD_MIN = 12;
/** Upper bound keeps PBKDF2 input (and request cost) bounded; generous for passphrases. */
export const PASSWORD_MAX = 256;

type Purpose = "register" | "login";

export type FlowCtx = {
  d1: D1Database;
  deps: AuthDeps;
  pepper: string;
  appOrigin: string;
};

export type PublicUser = {
  id: string;
  email: string;
  isSystemAdmin: boolean;
  householdId: string | null;
  role: "founder" | "member" | null;
};

export type StartResult = { flowId: string; mail: MailMessage | null };
export type CompleteResult = { user: PublicUser; token: string; mail: MailMessage | null };

const flowExpired = () => new ApiError(400, "flow_expired");
const invalidCredentials = () => new ApiError(401, "invalid_credentials");

function db(ctx: FlowCtx): DrizzleD1Database {
  return getDb(ctx.d1);
}

export function toPublicUser(row: {
  id: string;
  email: string;
  isSystemAdmin: boolean;
  householdId: string | null;
  role: string | null;
}): PublicUser {
  const role = row.role === "founder" || row.role === "member" ? row.role : null;
  const householdId = role ? row.householdId : null;
  return { id: row.id, email: row.email, isSystemAdmin: row.isSystemAdmin, householdId, role: householdId ? role : null };
}

/**
 * true = may send. false = per-address limit hit (caller still answers 202, without mail).
 * Global daily limit -> 503 mail_unavailable (same for every address, so it reveals nothing).
 * `email` must be normalized (the quota key hashes it as given).
 */
async function mailAllowed(ctx: FlowCtx, email: string): Promise<boolean> {
  const quota = await takeMailQuota(db(ctx), email, ctx.deps.now());
  if (quota === "global_limit") throw mailUnavailable();
  return quota === "ok";
}

function mailUnavailable(): ApiError {
  log("error", "mail_global_limit", { module: "auth" });
  return new ApiError(503, "mail_unavailable");
}

async function createFlow(ctx: FlowCtx, purpose: Purpose, email: string, payload: string | null) {
  const flowId = randomToken();
  const code = generateCode();
  await db(ctx)
    .insert(authFlows)
    .values({
      idHash: await sha256Hex(flowId),
      purpose,
      email,
      codeHash: await sha256Hex(code),
      attempts: 0,
      payload,
      expiresAt: ctx.deps.now() + FLOW_TTL_MS,
    });
  return { flowId, code };
}

/**
 * Consumes one attempt; on the right code deletes the flow (single use) and returns it.
 * `collapse`: every failure (unknown, expired, exhausted, wrong code) throws the same invalid_code.
 */
async function consumeFlow(ctx: FlowCtx, purpose: Purpose, flowId: string, code: string, collapse = false) {
  const expired = () => (collapse ? new ApiError(400, "invalid_code") : new ApiError(400, "flow_expired"));
  if (!isTokenFormat(flowId)) throw expired();
  const idHash = await sha256Hex(flowId);
  const [row] = await db(ctx)
    .update(authFlows)
    .set({ attempts: sql`${authFlows.attempts} + 1` })
    .where(
      and(
        eq(authFlows.idHash, idHash),
        eq(authFlows.purpose, purpose),
        lt(authFlows.attempts, MAX_ATTEMPTS),
        gt(authFlows.expiresAt, ctx.deps.now()),
      ),
    )
    .returning();
  if (!row) throw expired();
  if (!constantTimeEqual(await sha256Hex(code), row.codeHash)) {
    if (row.attempts >= MAX_ATTEMPTS) {
      await db(ctx).delete(authFlows).where(eq(authFlows.idHash, idHash));
      throw expired();
    }
    throw new ApiError(400, "invalid_code");
  }
  const deleted = await db(ctx).delete(authFlows).where(eq(authFlows.idHash, idHash)).returning({ idHash: authFlows.idHash });
  if (deleted.length === 0) throw expired(); // a concurrent request with the same code won
  return row;
}

async function findUserByEmail(ctx: FlowCtx, email: string) {
  const [row] = await db(ctx).select().from(users).where(eq(users.email, email)).limit(1);
  return row;
}

/**
 * Always answers `{ flowId }` (anti-enumeration): new + whitelisted -> code mail and flow row;
 * already registered -> "alreadyRegistered" mail, no flow; not whitelisted -> nothing.
 * The password hash is computed in every case so the timing stays similar.
 * `email` must be normalized; password length/pwned checks happen before (route).
 */
export async function startRegistration(ctx: FlowCtx, email: string, password: string): Promise<StartResult> {
  // Global limit first and for every address alike: a 503 only on mail paths would reveal them.
  if (await globalMailExhausted(db(ctx), ctx.deps.now())) throw mailUnavailable();
  const passwordHash = await hashPassword(password, ctx.pepper);
  const existing = await findUserByEmail(ctx, email);
  const [listed] = await db(ctx).select().from(whitelist).where(eq(whitelist.email, email)).limit(1);
  // flowId for the no-flow cases: same format, never stored, so verify fails generically.
  const decoy = randomToken();

  if (existing) {
    if (!(await mailAllowed(ctx, email))) return { flowId: decoy, mail: null };
    return { flowId: decoy, mail: { to: email, ...mailTemplates.alreadyRegistered(`${ctx.appOrigin}/login`) } };
  }
  if (!listed) return { flowId: decoy, mail: null };
  if (!(await mailAllowed(ctx, email))) return { flowId: decoy, mail: null };
  const { flowId, code } = await createFlow(ctx, "register", email, passwordHash);
  return { flowId, mail: { to: email, ...mailTemplates.registerCode(code) } };
}

/**
 * Creates the account only now (whitelist re-checked; unique e-mail guards double registration).
 * A-03: register/start hands out decoy flowIds for not-whitelisted/registered addresses, so EVERY
 * failure here (decoy/unknown flowId, wrong code, expired, exhausted, conflict) answers the same
 * `400 invalid_code`; a distinct `flow_expired` would tell real flows from decoys (whitelist oracle).
 */
export async function completeRegistration(
  ctx: FlowCtx,
  flowId: string,
  code: string,
  userAgent: string | undefined,
): Promise<CompleteResult> {
  const fail = () => new ApiError(400, "invalid_code");
  const flow = await consumeFlow(ctx, "register", flowId, code, true);
  const [listed] = await db(ctx).select().from(whitelist).where(eq(whitelist.email, flow.email)).limit(1);
  if (!listed || !flow.payload) throw fail();
  const now = ctx.deps.now();
  const id = crypto.randomUUID();
  const inserted = await db(ctx)
    .insert(users)
    .values({ id, email: flow.email, passwordHash: flow.payload, createdAt: now, passwordChangedAt: now })
    .onConflictDoNothing()
    .returning();
  const user = inserted[0];
  if (!user) throw fail(); // registered meanwhile via another flow
  const { token } = await createSession(ctx.d1, user.id, { now, userAgent, elevated: true });
  return { user: toPublicUser(user), token, mail: null };
}

/**
 * Unknown e-mail, wrong password and locked account all end in the same 401 after the same
 * PBKDF2 work. Failures are recorded only for existing, unlocked accounts.
 * `email` must be normalized (null = syntactically invalid, treated as unknown).
 */
export async function startPasswordLogin(ctx: FlowCtx, email: string | null, password: string): Promise<StartResult> {
  const user = email === null ? undefined : await findUserByEmail(ctx, email);
  const result = await verifyPassword(password, user?.passwordHash ?? null, ctx.pepper);
  if (!user || email === null) throw invalidCredentials();
  const now = ctx.deps.now();
  const { locked } = await checkLoginLock(db(ctx), user.id, now);
  // While locked, guesses cannot succeed, so they are not counted either (lock escalation
  // counts real guesses only, see limits.ts); the answer is the same 401 as everywhere else.
  if (locked) throw invalidCredentials();
  if (!result.ok) {
    await recordLoginFailure(db(ctx), user.id, now);
    throw invalidCredentials();
  }
  if (result.needsRehash) {
    await db(ctx)
      .update(users)
      .set({ passwordHash: await hashPassword(password, ctx.pepper) })
      .where(eq(users.id, user.id));
  }
  if (!(await mailAllowed(ctx, email))) return { flowId: randomToken(), mail: null };
  const { flowId, code } = await createFlow(ctx, "login", email, null);
  return { flowId, mail: { to: email, ...mailTemplates.loginCode(code) } };
}

/** Right code -> elevated session, login lock cleared, notice mail "password_login" (subject to quota). */
export async function completePasswordLogin(
  ctx: FlowCtx,
  flowId: string,
  code: string,
  userAgent: string | undefined,
): Promise<CompleteResult> {
  const flow = await consumeFlow(ctx, "login", flowId, code);
  const user = await findUserByEmail(ctx, flow.email);
  if (!user) throw flowExpired();
  const now = ctx.deps.now();
  await clearLoginFailures(db(ctx), user.id);
  const { token } = await createSession(ctx.d1, user.id, { now, userAgent, elevated: true });
  // A notice must never block the login: quota problems only skip the mail.
  const quota = await takeMailQuota(db(ctx), user.email, now);
  const mail =
    quota === "ok" ? { to: user.email, ...mailTemplates.notice("password_login", deviceLabel(userAgent)) } : null;
  if (!mail) log("warn", "notice_mail_skipped", { module: "auth" });
  return { user: toPublicUser(user), token, mail };
}

export async function getMe(d1: D1Database, userId: string): Promise<{ email: string } | undefined> {
  const [row] = await getDb(d1).select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  return row;
}
