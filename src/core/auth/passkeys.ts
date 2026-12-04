import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL, isoUint8Array } from "@simplewebauthn/server/helpers";
import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { getDb } from "@/core/db/client";
import { passkeys, sessions, users, webauthnChallenges } from "@/core/db/schema";
import { log } from "@/core/log";
import { mailTemplates } from "@/core/mail/templates";
import type { MailMessage } from "@/core/mail/types";
import { ApiError } from "@/core/server/errors";
import { deviceLabel } from "./device";
import { toPublicUser, type CompleteResult } from "./flows";
import { clearLoginFailures, takeMailQuota } from "./limits";
import { createSession, ELEVATION_MS, revokeSession, setElevated } from "./session";

/*
 * Passkeys (WebAuthn, security design 4.4, A-10). Rules:
 * - rpID = hostname of APP_ORIGIN, expectedOrigin = APP_ORIGIN exactly, user verification required.
 * - Challenges live in webauthn_challenges: single use (atomic DELETE ... RETURNING, consumed even
 *   when verification then fails), 5 min, bound to a purpose (login / elevate / register) and, for
 *   elevate/register, to the session's user.
 * - Passkey login never looks at the password login lock (owner's guaranteed way in) and clears it.
 * - Every login failure (unknown credential, wrong origin/rpId, used/expired challenge, UV missing,
 *   bad signature, counter regression, foreign userHandle) is the same 401 invalid_credentials as a
 *   wrong password. On session routes (elevate/register) failures are 400 passkey_rejected instead:
 *   there 401 means "no session" and would send the client to the login page.
 * - Storage: credential_id and public_key as base64url text, transports as JSON array text.
 * - WebAuthn user.id = UTF-8 bytes of users.id: stable per account, so re-registering on the same
 *   device replaces the old discoverable credential instead of piling up; it carries no personal data.
 *   user.name/displayName = the account e-mail: it is shown only in the user's own OS passkey sheet.
 * - Nothing here logs credential data, challenges or e-mail addresses (library errors are swallowed).
 */

const CHALLENGE_TTL_MS = 5 * 60_000;
const RP_NAME = "Homebase";
/** EdDSA, ES256, RS256. Pinned (instead of the library's runtime-detected default) and used for options and verify alike. */
const ALGORITHMS = [-8, -7, -257];

type ChallengePurpose = "login" | "elevate" | "register";

export type PasskeyCtx = { d1: D1Database; appOrigin: string; now: number };

export type PasskeyItem = { id: string; deviceLabel: string; createdAt: number; lastUsedAt: number | null };
export type SessionItem = { id: string; deviceLabel: string; createdAt: number; lastSeenDay: number; current: boolean };

const invalidCredentials = () => new ApiError(401, "invalid_credentials");
const rejected = () => new ApiError(400, "passkey_rejected");

function db(ctx: PasskeyCtx): DrizzleD1Database {
  return getDb(ctx.d1);
}

function rp(ctx: PasskeyCtx): { rpID: string; origin: string } {
  return { rpID: new URL(ctx.appOrigin).hostname, origin: ctx.appOrigin };
}

function webauthnUserId(userId: string): Uint8Array<ArrayBuffer> {
  return isoUint8Array.fromUTF8String(userId);
}

async function storeChallenge(ctx: PasskeyCtx, purpose: ChallengePurpose, challenge: string, userId: string | null): Promise<string> {
  const id = crypto.randomUUID();
  await db(ctx).insert(webauthnChallenges).values({ id, challenge, purpose, userId, expiresAt: ctx.now + CHALLENGE_TTL_MS });
  return id;
}

/** Atomically consumes the challenge; null when unknown, used, expired, of another purpose or another user. */
async function takeChallenge(ctx: PasskeyCtx, purpose: ChallengePurpose, challengeId: string, userId: string | null): Promise<string | null> {
  const owner = userId === null ? isNull(webauthnChallenges.userId) : eq(webauthnChallenges.userId, userId);
  const [row] = await db(ctx)
    .delete(webauthnChallenges)
    .where(
      and(
        eq(webauthnChallenges.id, challengeId),
        eq(webauthnChallenges.purpose, purpose),
        owner,
        gt(webauthnChallenges.expiresAt, ctx.now),
      ),
    )
    .returning({ challenge: webauthnChallenges.challenge });
  return row?.challenge ?? null;
}

function parseTransports(raw: string | null): string[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : undefined;
  } catch {
    return undefined;
  }
}

async function userPasskeys(ctx: PasskeyCtx, userId: string) {
  return db(ctx).select().from(passkeys).where(eq(passkeys.userId, userId));
}

/**
 * Verifies an assertion for `challenge`; `userId` restricts it to one account (elevation).
 * Returns the passkey's user id or null on any failure. Updates counter and last_used_at; a
 * counter regression (non-zero and <= stored) fails (the library checks, the UPDATE re-checks
 * against concurrent use). Synced passkeys always report 0, which stays allowed.
 */
async function verifyAssertion(
  ctx: PasskeyCtx,
  challenge: string,
  response: AuthenticationResponseJSON,
  userId: string | null,
): Promise<string | null> {
  const [pk] = await db(ctx).select().from(passkeys).where(eq(passkeys.credentialId, response.id)).limit(1);
  if (!pk || (userId !== null && pk.userId !== userId)) return null;
  const handle = response.response.userHandle;
  if (handle !== undefined && handle !== isoBase64URL.fromBuffer(webauthnUserId(pk.userId))) return null;
  const { rpID, origin } = rp(ctx);
  let newCounter: number;
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: pk.credentialId,
        publicKey: isoBase64URL.toBuffer(pk.publicKey),
        counter: pk.counter,
        transports: parseTransports(pk.transports),
      },
    });
    if (!result.verified || !result.authenticationInfo.userVerified) return null;
    newCounter = result.authenticationInfo.newCounter;
  } catch (err) {
    // The message may contain the challenge or credential data: only the error name is logged.
    log("warn", "passkey_verify_failed", { module: "auth", errorName: err instanceof Error ? err.name : "unknown" });
    return null;
  }
  const [updated] = await db(ctx)
    .update(passkeys)
    .set({ counter: newCounter, lastUsedAt: ctx.now })
    .where(newCounter === 0 ? eq(passkeys.id, pk.id) : and(eq(passkeys.id, pk.id), lt(passkeys.counter, newCounter)))
    .returning({ id: passkeys.id });
  return updated ? pk.userId : null;
}

// --- Login (public) ---

export async function passkeyLoginOptions(ctx: PasskeyCtx): Promise<{ challengeId: string; options: PublicKeyCredentialRequestOptionsJSON }> {
  const options = await generateAuthenticationOptions({ rpID: rp(ctx).rpID, userVerification: "required" });
  const challengeId = await storeChallenge(ctx, "login", options.challenge, null);
  return { challengeId, options };
}

/** Success: elevated session (the caller sets the cookie), login lock cleared, no notice mail (spec 4.3). */
export async function passkeyLogin(
  ctx: PasskeyCtx,
  challengeId: string,
  response: AuthenticationResponseJSON,
  userAgent: string | undefined,
): Promise<Omit<CompleteResult, "mail">> {
  const challenge = await takeChallenge(ctx, "login", challengeId, null);
  if (challenge === null) throw invalidCredentials();
  const userId = await verifyAssertion(ctx, challenge, response, null);
  if (userId === null) throw invalidCredentials();
  const [user] = await db(ctx).select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw invalidCredentials();
  await clearLoginFailures(db(ctx), userId);
  const { token } = await createSession(ctx.d1, userId, { now: ctx.now, userAgent, elevated: true });
  return { user: toPublicUser(user), token };
}

// --- Elevation by passkey (session) ---

export async function elevateOptions(ctx: PasskeyCtx, userId: string): Promise<{ challengeId: string; options: PublicKeyCredentialRequestOptionsJSON }> {
  const own = await userPasskeys(ctx, userId);
  if (own.length === 0) throw new ApiError(400, "no_passkey");
  const options = await generateAuthenticationOptions({
    rpID: rp(ctx).rpID,
    userVerification: "required",
    allowCredentials: own.map((p) => ({ id: p.credentialId, transports: parseTransports(p.transports) })),
  });
  const challengeId = await storeChallenge(ctx, "elevate", options.challenge, userId);
  return { challengeId, options };
}

export async function elevateWithPasskey(
  ctx: PasskeyCtx,
  userId: string,
  sessionId: string,
  challengeId: string,
  response: AuthenticationResponseJSON,
): Promise<void> {
  const challenge = await takeChallenge(ctx, "elevate", challengeId, userId);
  if (challenge === null) throw rejected();
  if ((await verifyAssertion(ctx, challenge, response, userId)) === null) throw rejected();
  await setElevated(ctx.d1, sessionId, ctx.now + ELEVATION_MS);
}

// --- Registration (session + elevation, checked by the route) ---

export async function registrationOptions(ctx: PasskeyCtx, userId: string): Promise<{ challengeId: string; options: PublicKeyCredentialCreationOptionsJSON }> {
  const [user] = await db(ctx).select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new ApiError(401, "unauthorized");
  const own = await userPasskeys(ctx, userId);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp(ctx).rpID,
    userName: user.email,
    userDisplayName: user.email,
    userID: webauthnUserId(userId),
    attestationType: "none",
    excludeCredentials: own.map((p) => ({ id: p.credentialId, transports: parseTransports(p.transports) })),
    authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
    supportedAlgorithmIDs: ALGORITHMS,
  });
  const challengeId = await storeChallenge(ctx, "register", options.challenge, userId);
  return { challengeId, options };
}

/** Stores the passkey and returns it plus the `passkey_added` notice (skipped when the mail quota is used up). */
export async function registerPasskey(
  ctx: PasskeyCtx,
  userId: string,
  challengeId: string,
  response: RegistrationResponseJSON,
  userAgent: string | undefined,
): Promise<{ passkey: PasskeyItem; mail: MailMessage | null }> {
  const challenge = await takeChallenge(ctx, "register", challengeId, userId);
  if (challenge === null) throw rejected();
  const { rpID, origin } = rp(ctx);
  let credential;
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      supportedAlgorithmIDs: ALGORITHMS,
    });
    if (!result.verified || !result.registrationInfo.userVerified) throw rejected();
    credential = result.registrationInfo.credential;
  } catch (err) {
    log("warn", "passkey_register_failed", { module: "auth", errorName: err instanceof Error ? err.name : "unknown" });
    throw rejected();
  }
  const item: PasskeyItem = { id: crypto.randomUUID(), deviceLabel: deviceLabel(userAgent), createdAt: ctx.now, lastUsedAt: null };
  const inserted = await db(ctx)
    .insert(passkeys)
    .values({
      ...item,
      userId,
      credentialId: credential.id,
      publicKey: isoBase64URL.fromBuffer(credential.publicKey),
      counter: credential.counter,
      transports: JSON.stringify(credential.transports ?? []),
    })
    .onConflictDoNothing()
    .returning({ id: passkeys.id });
  if (inserted.length === 0) throw rejected(); // credential id already registered
  return { passkey: item, mail: await notice(ctx, userId, "passkey_added", userAgent) };
}

// --- Device overview ---

async function notice(
  ctx: PasskeyCtx,
  userId: string,
  kind: "passkey_added" | "device_revoked",
  userAgent: string | undefined,
): Promise<MailMessage | null> {
  const [user] = await db(ctx).select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  // users.email is stored normalized, as the quota key requires. A notice never blocks the action.
  if ((await takeMailQuota(db(ctx), user.email, ctx.now, "notice")) !== "ok") {
    log("warn", "notice_mail_skipped", { module: "auth" });
    return null;
  }
  return { to: user.email, ...mailTemplates.notice(kind, deviceLabel(userAgent)) };
}

export async function listSessions(ctx: PasskeyCtx, userId: string, currentSessionId: string): Promise<SessionItem[]> {
  const rows = await db(ctx)
    .select({ id: sessions.id, deviceLabel: sessions.deviceLabel, createdAt: sessions.createdAt, lastSeenDay: sessions.lastSeenDay })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, ctx.now)))
    .orderBy(desc(sessions.createdAt));
  return rows.map((r) => ({ ...r, current: r.id === currentSessionId }));
}

/**
 * Own account only (else 404). Revoking another session sends `device_revoked`; revoking the
 * current one is a logout (route clears the cookie, no notice). Returns the notice, if any.
 */
export async function revokeOwnSession(
  ctx: PasskeyCtx,
  userId: string,
  currentSessionId: string,
  sessionId: string,
  userAgent: string | undefined,
): Promise<MailMessage | null> {
  if (!(await revokeSession(ctx.d1, userId, sessionId))) throw new ApiError(404, "not_found");
  if (sessionId === currentSessionId) return null;
  return notice(ctx, userId, "device_revoked", userAgent);
}

export async function listPasskeys(ctx: PasskeyCtx, userId: string): Promise<PasskeyItem[]> {
  return db(ctx)
    .select({ id: passkeys.id, deviceLabel: passkeys.deviceLabel, createdAt: passkeys.createdAt, lastUsedAt: passkeys.lastUsedAt })
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .orderBy(desc(passkeys.createdAt));
}

/** Own passkey only (else 404); the route checks elevation first. */
export async function deletePasskey(ctx: PasskeyCtx, userId: string, passkeyId: string, userAgent: string | undefined): Promise<MailMessage | null> {
  const deleted = await db(ctx)
    .delete(passkeys)
    .where(and(eq(passkeys.id, passkeyId), eq(passkeys.userId, userId)))
    .returning({ id: passkeys.id });
  if (deleted.length === 0) throw new ApiError(404, "not_found");
  return notice(ctx, userId, "device_revoked", userAgent);
}
