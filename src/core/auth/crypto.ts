// WebCrypto only (runs in workerd). No node:crypto.
const ITERATIONS = 60000;
// workerd hard limit for PBKDF2 iterations; higher values throw in deriveBits.
const MAX_ITERATIONS = 100_000;
const VERSION = "v1";
const SALT_BYTES = 16;
const enc = new TextEncoder();

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replaceAll("-", "+").replaceAll("_", "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function randomToken(): string {
  return toB64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function isTokenFormat(s: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(s);
}

export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** 6 digits, uniform via rejection sampling. */
export function generateCode(): string {
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    const v = buf[0] as number;
    if (v < limit) return String(v % 1_000_000).padStart(6, "0");
  }
}

async function derive(password: string, pepper: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256,
  );
  const hk = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", hk, bits));
}

export async function hashPassword(password: string, pepper: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const mac = await derive(password, pepper, salt, ITERATIONS);
  return `${VERSION}$${String(ITERATIONS)}$${toB64url(salt)}$${toB64url(mac)}`;
}

// Fixed, non-secret salt: only used to burn the same CPU time for unknown accounts.
const DUMMY_SALT = new Uint8Array(SALT_BYTES);

export async function verifyPassword(
  password: string,
  stored: string | null,
  pepper: string,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  if (stored === null) {
    await derive(password, pepper, DUMMY_SALT, ITERATIONS);
    return { ok: false, needsRehash: false };
  }
  const parts = stored.split("$");
  const [version, iterRaw, saltRaw, hashRaw] = parts;
  const iterations = Number(iterRaw);
  const salt = saltRaw === undefined ? null : fromB64url(saltRaw);
  const expected = hashRaw === undefined ? null : fromB64url(hashRaw);
  if (
    parts.length !== 4 ||
    version !== VERSION ||
    !/^[0-9]+$/.test(iterRaw ?? "") ||
    !Number.isSafeInteger(iterations) ||
    iterations < 1 ||
    iterations > MAX_ITERATIONS ||
    salt === null ||
    salt.length === 0 ||
    expected === null ||
    expected.length === 0
  ) {
    return { ok: false, needsRehash: false };
  }
  const mac = await derive(password, pepper, salt, iterations);
  const ok = constantTimeEqual(toB64url(mac), toB64url(expected));
  return { ok, needsRehash: ok && iterations !== ITERATIONS };
}
