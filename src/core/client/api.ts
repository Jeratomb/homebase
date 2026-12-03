const MAX_RETRIES = 2;
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_DELAY_MS = 30_000;
const MAX_RETRY_AFTER_MS = 60_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterMs: number | null;

  constructor(status: number, code: string, retryAfterMs: number | null = null) {
    super(code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

function parseRetryAfter(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

async function readErrorCode(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null && "error" in body) {
      const { error } = body;
      if (typeof error === "string") return error;
    }
  } catch {
    // Body is not JSON; fall through.
  }
  return "unknown_error";
}

export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  let headers = init?.headers;
  if (typeof init?.body === "string") {
    const h = new Headers(headers);
    // The API only accepts application/json; fetch would default a string body to text/plain.
    if (!h.has("Content-Type")) h.set("Content-Type", "application/json");
    headers = h;
  }
  const res = await fetch(path, { ...init, ...(headers ? { headers } : {}), credentials: "same-origin" });
  if (!res.ok) {
    throw new ApiError(
      res.status,
      await readErrorCode(res),
      parseRetryAfter(res.headers.get("Retry-After")),
    );
  }
  return res;
}

export function queryRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 429) return failureCount <= MAX_RATE_LIMIT_RETRIES;
    if (error.status >= 400 && error.status < 500) return false;
  }
  return failureCount <= MAX_RETRIES;
}

export function queryRetryDelay(failureCount: number, error: unknown): number {
  if (error instanceof ApiError && error.retryAfterMs !== null) {
    return Math.min(error.retryAfterMs, MAX_RETRY_AFTER_MS);
  }
  const base = Math.min(1000 * 2 ** failureCount, MAX_DELAY_MS);
  return base + Math.random() * 250;
}
