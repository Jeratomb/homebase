import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";

/*
 * Software authenticator for tests: ES256 (P-256) keys via WebCrypto, attestation "none",
 * hand-rolled CBOR for the COSE key and attestationObject. It builds real WebAuthn responses
 * that @simplewebauthn/server verifies unmocked. Keys are generated at runtime, never stored.
 * Knobs to simulate faulty/hostile clients: uv (drop the UV flag), origin, rpId, counter.
 */

type Cbor = number | string | Uint8Array | Cbor[] | Map<number | string, Cbor> | { [k: string]: Cbor };

function cborHead(major: number, n: number): number[] {
  const m = major << 5;
  if (n < 24) return [m | n];
  if (n < 0x100) return [m | 24, n];
  if (n < 0x10000) return [m | 25, n >> 8, n & 0xff];
  return [m | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Minimal CBOR encoder: unsigned/negative ints, byte strings, text strings, arrays, maps. */
export function cbor(value: Cbor): Uint8Array {
  const out: number[] = [];
  const enc = (v: Cbor): void => {
    if (typeof v === "number") {
      if (!Number.isInteger(v)) throw new Error("cbor: integers only");
      out.push(...(v >= 0 ? cborHead(0, v) : cborHead(1, -1 - v)));
    } else if (typeof v === "string") {
      const b = new TextEncoder().encode(v);
      out.push(...cborHead(3, b.length), ...b);
    } else if (v instanceof Uint8Array) {
      out.push(...cborHead(2, v.length), ...v);
    } else if (Array.isArray(v)) {
      out.push(...cborHead(4, v.length));
      v.forEach(enc);
    } else {
      const entries = v instanceof Map ? [...v.entries()] : Object.entries(v);
      out.push(...cborHead(5, entries.length));
      for (const [k, val] of entries) {
        enc(k);
        enc(val);
      }
    }
  };
  enc(value);
  return new Uint8Array(out);
}

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}

/** WebCrypto returns raw r||s; WebAuthn ES256 signatures are DER SEQUENCE { INTEGER r, INTEGER s }. */
function derSignature(raw: Uint8Array): Uint8Array {
  const int = (x: Uint8Array) => {
    let i = 0;
    while (i < x.length - 1 && x[i] === 0) i++;
    let v = x.slice(i);
    if ((v[0] ?? 0) & 0x80) v = concat(new Uint8Array([0]), v);
    return concat(new Uint8Array([0x02, v.length]), v);
  };
  const body = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(new Uint8Array([0x30, body.length]), body);
}

const FLAG_UP = 0x01;
const FLAG_UV = 0x04;
const FLAG_AT = 0x40;

type StoredCredential = { id: string; keys: CryptoKeyPair; userHandle: string; rpId: string; counter: number };

export type ClientOpts = {
  /** Default: the test APP_ORIGIN. */
  origin?: string;
  /** Default: the rp id from the options. */
  rpId?: string;
  /** false drops the UV flag (PIN/biometrics not performed). Default true. */
  uv?: boolean;
};

export class SoftAuthenticator {
  readonly credentials: StoredCredential[] = [];

  /** "increment" behaves like a device-bound key (+1 per assertion); "zero" like a synced passkey. */
  constructor(private readonly counterMode: "increment" | "zero" = "increment") {}

  async register(options: PublicKeyCredentialCreationOptionsJSON, o: ClientOpts = {}): Promise<RegistrationResponseJSON> {
    const rpId = o.rpId ?? options.rp.id ?? "localhost";
    const keys = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = (await crypto.subtle.exportKey("jwk", keys.publicKey)) as JsonWebKey;
    const coseKey = cbor(
      new Map<number, Cbor>([
        [1, 2], // kty: EC2
        [3, -7], // alg: ES256
        [-1, 1], // crv: P-256
        [-2, fromB64url(jwk.x ?? "")],
        [-3, fromB64url(jwk.y ?? "")],
      ]),
    );
    const credId = crypto.getRandomValues(new Uint8Array(16));
    const flags = FLAG_UP | FLAG_AT | (o.uv === false ? 0 : FLAG_UV);
    const authData = concat(
      await sha256(utf8(rpId)),
      new Uint8Array([flags]),
      u32(0),
      new Uint8Array(16), // AAGUID (none)
      new Uint8Array([0, credId.length]),
      credId,
      coseKey,
    );
    const clientData = utf8(
      JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin: o.origin ?? "http://localhost:5173", crossOrigin: false }),
    );
    const id = b64url(credId);
    this.credentials.push({ id, keys, userHandle: options.user.id, rpId, counter: 0 });
    return {
      id,
      rawId: id,
      type: "public-key",
      response: {
        clientDataJSON: b64url(clientData),
        attestationObject: b64url(cbor({ fmt: "none", attStmt: {}, authData })),
        transports: ["internal", "hybrid"],
      },
      clientExtensionResults: {},
      authenticatorAttachment: "platform",
    };
  }

  /**
   * Picks the first own credential allowed by the options (any own one when allowCredentials is empty),
   * or `credentialId` when given. `counter` overrides the reported signature counter.
   */
  async authenticate(
    options: PublicKeyCredentialRequestOptionsJSON,
    o: ClientOpts & { credentialId?: string; counter?: number } = {},
  ): Promise<AuthenticationResponseJSON> {
    const allowed = options.allowCredentials?.map((c) => c.id) ?? [];
    const cred = this.credentials.find((c) =>
      o.credentialId !== undefined ? c.id === o.credentialId : allowed.length === 0 || allowed.includes(c.id),
    );
    if (!cred) throw new Error("no matching credential");
    if (o.counter !== undefined) cred.counter = o.counter;
    else if (this.counterMode === "increment") cred.counter += 1;
    const rpId = o.rpId ?? options.rpId ?? cred.rpId;
    const flags = FLAG_UP | (o.uv === false ? 0 : FLAG_UV);
    const authData = concat(await sha256(utf8(rpId)), new Uint8Array([flags]), u32(cred.counter));
    const clientData = utf8(
      JSON.stringify({ type: "webauthn.get", challenge: options.challenge, origin: o.origin ?? "http://localhost:5173", crossOrigin: false }),
    );
    const signed = concat(authData, await sha256(clientData));
    const raw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cred.keys.privateKey, signed));
    return {
      id: cred.id,
      rawId: cred.id,
      type: "public-key",
      response: {
        clientDataJSON: b64url(clientData),
        authenticatorData: b64url(authData),
        signature: b64url(derSignature(raw)),
        userHandle: cred.userHandle,
      },
      clientExtensionResults: {},
      authenticatorAttachment: "platform",
    };
  }
}
