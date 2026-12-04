import { log } from "@/core/log";

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const TIMEOUT_MS = 2000;

async function sha1Upper(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** k-anonymity range lookup: only the 5-char hash prefix leaves the Worker. null = service unavailable. */
export function createPwnedChecker(fetcher: typeof fetch = (input, init) => fetch(input, init)) {
  return async (password: string): Promise<boolean | null> => {
    try {
      const hash = await sha1Upper(password);
      const prefix = hash.slice(0, 5);
      const suffix = hash.slice(5);
      const res = await fetcher(RANGE_URL + prefix, {
        headers: { "Add-Padding": "true" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error("hibp_status");
      const text = await res.text();
      for (const line of text.split(/\r?\n/)) {
        const [s, count] = line.trim().split(":");
        if (s?.toUpperCase() === suffix && Number(count) > 0) return true;
      }
      return false;
    } catch (err) {
      log("warn", "hibp_unavailable", { module: "auth", errorName: err instanceof Error ? err.name : "unknown" });
      return null;
    }
  };
}
