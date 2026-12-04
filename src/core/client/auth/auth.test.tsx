import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "../query";
import { createAppRouter } from "../router";
import { strings } from "./strings";

const startAuthentication = vi.fn();
vi.mock("@simplewebauthn/browser", () => ({
  startAuthentication: (...a: unknown[]) => startAuthentication(...a) as unknown,
  startRegistration: vi.fn(),
}));

type Handler = (init?: RequestInit) => Response;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function stubFetch(routes: Record<string, Handler>) {
  const m = vi.fn((input: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${input}`;
    const h = routes[key];
    return Promise.resolve(h ? h(init) : json({ error: "not_found" }, 404));
  });
  vi.stubGlobal("fetch", m);
  return m;
}

const calls = (m: ReturnType<typeof stubFetch>, key: string) =>
  m.mock.calls.filter(([p, i]) => `${(i)?.method ?? "GET"} ${p}` === key);

async function renderAt(url: string) {
  const qc = createQueryClient();
  const router = createAppRouter([], createMemoryHistory({ initialEntries: [url] }), qc);
  await router.load();
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const me = (householdId: string | null) => ({
  user: { id: "u1", email: "a@b.de", isSystemAdmin: false, householdId, role: householdId ? "founder" : null },
  elevatedUntil: null,
});

beforeEach(() => {
  startAuthentication.mockReset();
  window.turnstile = {
    render: (_el: unknown, o: { callback: (t: string) => void }) => {
      o.callback("tok");
      return "w1";
    },
    reset: vi.fn(),
    remove: vi.fn(),
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (window as { turnstile?: unknown }).turnstile;
});

describe("session gate", () => {
  it("redirects to login once on 401", async () => {
    const f = stubFetch({
      "GET /api/auth/me": () => json({ error: "unauthorized" }, 401),
      "GET /api/auth/config": () => json({ turnstileSiteKey: "k" }),
      "POST /api/auth/passkey/login/options": () => json({ challengeId: "c", options: { challenge: "x" } }),
    });
    const router = await renderAt("/einkauf");
    await screen.findByRole("heading", { name: strings.login.title });
    expect(router.state.location.pathname).toBe("/login");
    expect(new URLSearchParams(router.state.location.searchStr).get("next")).toBe("/einkauf");
    expect(calls(f, "GET /api/auth/me")).toHaveLength(1);
  });

  it("logged in without household shows NoHousehold", async () => {
    stubFetch({ "GET /api/auth/me": () => json(me(null)) });
    await renderAt("/");
    expect(await screen.findByText(strings.noHousehold.text)).toBeTruthy();
  });
});

describe("login page", () => {
  it("passkey cancel shows password option", async () => {
    stubFetch({
      "GET /api/auth/me": () => json({ error: "unauthorized" }, 401),
      "GET /api/auth/config": () => json({ turnstileSiteKey: "k" }),
      "POST /api/auth/passkey/login/options": () => json({ challengeId: "c", options: { challenge: "x" } }),
    });
    startAuthentication.mockRejectedValue(Object.assign(new Error("x"), { name: "NotAllowedError" }));
    await renderAt("/login");
    const btn = await screen.findByRole("button", { name: strings.login.passkey });
    await waitFor(() => {
      expect((btn as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(btn);
    expect(await screen.findByText(strings.login.passkeyCancelled)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.login.usePassword })).toBeTruthy();
  });
});

describe("code page", () => {
  it("submits 6 digits only", async () => {
    const f = stubFetch({
      "POST /api/auth/login/password": () => json({ flowId: "f1" }, 202),
      "GET /api/auth/config": () => json({ turnstileSiteKey: "k" }),
      "POST /api/auth/passkey/login/options": () => json({ challengeId: "c", options: { challenge: "x" } }),
      "GET /api/auth/me": () => json({ error: "unauthorized" }, 401),
      "POST /api/auth/login/verify": () => json({ error: "invalid_code" }, 400),
    });
    await renderAt("/login");
    fireEvent.click(await screen.findByRole("button", { name: strings.login.usePassword }));
    fireEvent.change(screen.getByLabelText(strings.fields.email), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(strings.fields.password), { target: { value: "correct horse battery" } });
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>("button", { name: strings.login.submit }).disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole("button", { name: strings.login.submit }));
    const input = await screen.findByLabelText(strings.code.label);
    fireEvent.change(input, { target: { value: "12ab34-56x789" } });
    expect((input as HTMLInputElement).value).toBe("123456");
    fireEvent.click(screen.getByRole("button", { name: strings.code.submit }));
    expect(await screen.findByText(strings.code.invalid)).toBeTruthy();
    const body = JSON.parse((calls(f, "POST /api/auth/login/verify")[0]?.[1] as RequestInit).body as string) as unknown;
    expect(body).toEqual({ flowId: "f1", code: "123456" });
  });
});

describe("reset page", () => {
  it("reads token from fragment and does not call API on load", async () => {
    const f = stubFetch({ "POST /api/auth/password/reset": () => new Response(null, { status: 204 }) });
    const replace = vi.spyOn(window.history, "replaceState");
    window.location.hash = "#token=abc123";
    await renderAt("/reset");
    const pw = await screen.findByLabelText(strings.fields.newPassword);
    expect(f).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalled();
    expect(window.location.hash).toBe("");
    fireEvent.change(pw, { target: { value: "a long enough password" } });
    fireEvent.click(screen.getByRole("button", { name: strings.reset.submit }));
    await waitFor(() => {
      expect(calls(f, "POST /api/auth/password/reset")).toHaveLength(1);
    });
    const body = JSON.parse((calls(f, "POST /api/auth/password/reset")[0]?.[1] as RequestInit).body as string) as unknown;
    expect(body).toEqual({ token: "abc123", password: "a long enough password" });
  });
});
