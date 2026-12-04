/** Reachable without a session. */
export const PUBLIC_PATHS: ReadonlySet<string> = new Set(["/login", "/register", "/verify", "/forgot", "/reset"]);
/** Reachable while logged in but without a household. */
export const HOUSEHOLDLESS_PATHS: ReadonlySet<string> = new Set(["/no-household", "/settings/security", "/passkey-setup"]);
/** Pages that render without the bottom navigation. */
export const BARE_PATHS: ReadonlySet<string> = new Set([...PUBLIC_PATHS, "/no-household", "/passkey-setup"]);
