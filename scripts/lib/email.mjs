// Keep the rules identical to src/core/auth/email.ts (which this script cannot import).
const MAX_LENGTH = 254;

export function normalizeEmail(raw) {
  const email = raw.trim().normalize("NFKC").toLowerCase();
  if (email.length === 0 || email.length > MAX_LENGTH) return null;
  const parts = email.split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (local.length === 0 || domain.length === 0) return null;
  if (!domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(email)) return null;
  return email;
}

// Allow-list (design 4.3): the address is later embedded in a CLI/SQL argument.
const CLI_SAFE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function assertCliSafeEmail(email) {
  if (typeof email !== "string" || email.length > MAX_LENGTH || !CLI_SAFE.test(email)) {
    throw new Error("E-Mail enthält unzulässige Zeichen für den CLI-Einsatz.");
  }
}
