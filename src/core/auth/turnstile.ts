const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 3000;

/** Fail closed: any problem (empty token, network, timeout, non-2xx, bad JSON) means "not verified". */
export function createTurnstileVerifier(secret: string, fetcher: typeof fetch = (input, init) => fetch(input, init)) {
  return async (token: string, ip: string): Promise<boolean> => {
    if (!token) return false;
    try {
      const body = new URLSearchParams({ secret, response: token, remoteip: ip });
      const res = await fetcher(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) return false;
      const json = await res.json<{ success?: unknown }>();
      return json.success === true;
    } catch {
      return false;
    }
  };
}
