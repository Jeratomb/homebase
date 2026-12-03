import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch, queryRetry, queryRetryDelay } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("queryRetry", () => {
  it("retries 429 up to 3 failures", () => {
    const e = new ApiError(429, "rate_limited");
    expect([0, 1, 2].map((n) => queryRetry(n, e))).toEqual([true, true, true]);
    expect(queryRetry(3, e)).toBe(false);
  });
  it.each([400, 401, 403, 404, 405, 409, 410, 422, 499])("never retries %i", (status) => {
    expect(queryRetry(0, new ApiError(status, "x"))).toBe(false);
  });
  it("retries 500 until failureCount 2", () => {
    const e = new ApiError(500, "x");
    expect(queryRetry(0, e)).toBe(true);
    expect(queryRetry(2, e)).toBe(true);
    expect(queryRetry(3, e)).toBe(false);
  });
  it("retries network errors until failureCount 2", () => {
    const e = new TypeError("Failed to fetch");
    expect(queryRetry(2, e)).toBe(true);
    expect(queryRetry(3, e)).toBe(false);
  });
});

describe("apiFetch Content-Type", () => {
  function stub() {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const contentTypeOf = (m: ReturnType<typeof stub>) =>
    new Headers((m.mock.calls[0] as [string, RequestInit])[1].headers).get("Content-Type");

  it("sets application/json for a string body", async () => {
    const m = stub();
    await apiFetch("/api/x", { method: "PATCH", body: JSON.stringify({ a: 1 }) });
    expect(contentTypeOf(m)).toBe("application/json");
  });
  it("keeps a caller-set Content-Type", async () => {
    const m = stub();
    await apiFetch("/api/x", { method: "POST", body: "a", headers: { "content-type": "text/plain" } });
    expect(contentTypeOf(m)).toBe("text/plain");
  });
  it("sets no Content-Type without a body", async () => {
    const m = stub();
    await apiFetch("/api/x");
    expect(contentTypeOf(m)).toBeNull();
  });
});

describe("queryRetryDelay", () => {
  it("honours Retry-After", () => {
    expect(queryRetryDelay(0, new ApiError(429, "rate_limited", 30000))).toBe(30000);
  });
  it("caps Retry-After at 60000 ms", () => {
    expect(queryRetryDelay(0, new ApiError(429, "rate_limited", 86_400_000))).toBe(60000);
  });
  it("uses exponential backoff with jitter", () => {
    const e = new TypeError("x");
    for (const [n, base] of [[0, 1000], [1, 2000], [2, 4000], [10, 30000]] as const) {
      const d = queryRetryDelay(n, e);
      expect(d).toBeGreaterThanOrEqual(base);
      expect(d).toBeLessThanOrEqual(base + 250);
    }
  });
});

describe("apiFetch", () => {
  it("throws ApiError with code and retryAfter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "rate_limited" }), {
        status: 429,
        headers: { "Retry-After": "12" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const err = await apiFetch("/api/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 429, code: "rate_limited", retryAfterMs: 12000 });
    expect(fetchMock).toHaveBeenCalledWith("/api/x", { credentials: "same-origin" });
  });
  it("uses unknown_error for a non-JSON body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })));
    const err = await apiFetch("/api/x").catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 502, code: "unknown_error", retryAfterMs: null });
  });
  it.each(["", "   ", "Wed, 21 Oct 2026 07:28:00 GMT"])("ignores Retry-After %j", async (value) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{}", { status: 429, headers: { "Retry-After": value } }),
      ),
    );
    const err = await apiFetch("/api/x").catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 429, retryAfterMs: null });
  });
  it("returns the response on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("ok")));
    expect((await apiFetch("/api/x")).status).toBe(200);
  });
});
