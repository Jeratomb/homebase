// Keep the rules identical to scripts/lib/email.mjs (which cannot import TS).
const MAX_LENGTH = 254;

export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().normalize("NFKC").toLowerCase();
  if (email.length === 0 || email.length > MAX_LENGTH) return null;
  const parts = email.split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts as [string, string];
  if (local.length === 0 || domain.length === 0) return null;
  if (!domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(email)) return null;
  return email;
}
