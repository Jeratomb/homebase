import { afterEach, describe, expect, it, vi } from "vitest";
import { createPwnedChecker } from "@/core/auth/hibp";

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const PREFIX = "5BAA6";
const SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

function fake(body: string, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(body, { status });
  }) as typeof fetch;
  return { f, calls };
}
afterEach(() => vi.restoreAllMocks());

describe("hibp", () => {
  it("sends only the 5-char prefix and the padding header", async () => {
    const { f, calls } = fake("AAAA:1");
    await createPwnedChecker(f)("password");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`https://api.pwnedpasswords.com/range/${PREFIX}`);
    expect(calls[0]!.url).not.toContain(SUFFIX);
    expect(calls[0]!.init?.body).toBeUndefined();
    expect(new Headers(calls[0]!.init?.headers).get("Add-Padding")).toBe("true");
  });
  it("hit with count > 0 (CRLF) is true", async () => {
    const { f } = fake(`0000:1\r\n${SUFFIX}:3\r\nFFFF:2\r\n`);
    expect(await createPwnedChecker(f)("password")).toBe(true);
  });
  it("padding entry with count 0 and no match are false", async () => {
    expect(await createPwnedChecker(fake(`${SUFFIX}:0\r\n`).f)("password")).toBe(false);
    expect(await createPwnedChecker(fake("ABC:5").f)("password")).toBe(false);
  });
  it("timeout, network error and non-2xx give null and log hibp_unavailable", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const timeout = (async () => { throw new DOMException("t", "TimeoutError"); }) as typeof fetch;
    expect(await createPwnedChecker(timeout)("password")).toBeNull();
    expect(await createPwnedChecker(fake("", 503).f)("password")).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
    const line = String(warn.mock.calls[0]![0]);
    expect(line).toContain("hibp_unavailable");
    expect(line).not.toContain(PREFIX);
  });
});
