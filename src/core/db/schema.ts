import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Unix ms (UTC). */
  createdAt: integer("created_at").notNull(),
});

// --- Account tables (not household-scoped; access only from src/core/auth, src/core/mail, scripts). All times Unix ms (UTC). ---

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    /** Normalized (trimmed, lower-case). */
    email: text("email").notNull(),
    /** Format `v1$<iter>$<saltB64url>$<hashB64url>`. */
    passwordHash: text("password_hash").notNull(),
    isSystemAdmin: integer("is_system_admin", { mode: "boolean" }).notNull().default(false),
    householdId: text("household_id").references(() => households.id, { onDelete: "set null" }),
    role: text("role"),
    createdAt: integer("created_at").notNull(),
    passwordChangedAt: integer("password_changed_at").notNull(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 hex of the session token. */
    tokenHash: text("token_hash").notNull(),
    deviceLabel: text("device_label").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    lastSeenDay: integer("last_seen_day").notNull(),
    elevatedUntil: integer("elevated_until"),
  },
  (t) => [uniqueIndex("sessions_token_hash_unique").on(t.tokenHash), index("sessions_user_id_idx").on(t.userId)],
);

export const passkeys = sqliteTable(
  "passkeys",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    credentialId: text("credential_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    /** JSON array of AuthenticatorTransport strings. */
    transports: text("transports"),
    deviceLabel: text("device_label").notNull(),
    createdAt: integer("created_at").notNull(),
    lastUsedAt: integer("last_used_at"),
  },
  (t) => [uniqueIndex("passkeys_credential_id_unique").on(t.credentialId), index("passkeys_user_id_idx").on(t.userId)],
);

export const authFlows = sqliteTable("auth_flows", {
  idHash: text("id_hash").primaryKey(),
  /** `register` | `login` | `elevate`. */
  purpose: text("purpose").notNull(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  /** Flow data, e.g. the password hash for registration. */
  payload: text("payload"),
  expiresAt: integer("expires_at").notNull(),
});

export const webauthnChallenges = sqliteTable("webauthn_challenges", {
  id: text("id").primaryKey(),
  challenge: text("challenge").notNull(),
  /** `register` | `login` | `elevate`. */
  purpose: text("purpose").notNull(),
  userId: text("user_id"),
  expiresAt: integer("expires_at").notNull(),
});

export const passwordResets = sqliteTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
});

export const whitelist = sqliteTable("whitelist", {
  /** Normalized e-mail. */
  email: text("email").primaryKey(),
  addedAt: integer("added_at").notNull(),
});

export const authLimits = sqliteTable("auth_limits", {
  /** e.g. `login:<sha256(email)>`, `mail:<sha256(email)>`, `mail:global:<day>`; never a plain e-mail. */
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: integer("window_start").notNull(),
  lockedUntil: integer("locked_until"),
});
