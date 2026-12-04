import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "../query";
import { createAppRouter } from "../router";
import { strings as appStrings } from "../strings";
import { ME_KEY } from "./api";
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

async function renderAt(url: string, client?: QueryClient) {
  const qc = client ?? createQueryClient();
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

describe("me errors that are not 401", () => {
  const noRetry = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

  it("keeps working with cached session data", async () => {
    stubFetch({ "GET /api/auth/me": () => json({ error: "boom" }, 500) });
    const qc = noRetry();
    qc.setQueryData(ME_KEY, me("h1"), { updatedAt: Date.now() - 120_000 });
    await renderAt("/", qc);
    expect(await screen.findByText(appStrings.noModules)).toBeTruthy();
  });

  it("shows a German error with retry and no raw code", async () => {
    stubFetch({ "GET /api/auth/me": () => json({ error: "unknown_error" }, 500) });
    await renderAt("/", noRetry());
    expect(await screen.findByText(strings.loadError.text)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.loadError.retry })).toBeTruthy();
    expect(screen.queryByText(/unknown_error|Something went wrong/)).toBeNull();
  });
});

describe("load error retry", () => {
  it("re-runs the gate and renders the page when me recovers", async () => {
    let n = 0;
    stubFetch({
      "GET /api/auth/me": () => {
        n += 1;
        return n === 1 ? json({ error: "boom" }, 500) : json(me("h1"));
      },
    });
    await renderAt("/", new QueryClient({ defaultOptions: { queries: { retry: false } } }));
    fireEvent.click(await screen.findByRole("button", { name: strings.loadError.retry }));
    expect(await screen.findByText(appStrings.noModules)).toBeTruthy();
  });
});

describe("security page", () => {
  it("refetches registration options after elevation", async () => {
    let optionCalls = 0;
    stubFetch({
      "GET /api/auth/me": () => json({ ...me("h1"), elevatedUntil: Date.now() + 600_000 }),
      "GET /api/auth/sessions": () => json({ sessions: [] }),
      "GET /api/auth/passkeys": () => json({ passkeys: [] }),
      "POST /api/auth/passkey/register/options": () => {
        optionCalls += 1;
        return optionCalls === 1
          ? json({ error: "elevation_required" }, 403)
          : json({ challengeId: "c", options: { challenge: "x" } });
      },
      "POST /api/auth/elevate/passkey/options": () => json({ error: "no_passkeys" }, 400),
      "POST /api/auth/elevate/start": () => json({ flowId: "f1" }, 202),
      "POST /api/auth/elevate/verify": () => new Response(null, { status: 204 }),
    });
    await renderAt("/settings/security");
    fireEvent.click(await screen.findByRole("button", { name: strings.security.addPasskey }));
    fireEvent.click(await screen.findByRole("button", { name: strings.security.elevation.mail }));
    fireEvent.change(await screen.findByLabelText(strings.security.elevation.codeLabel), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: strings.security.elevation.submit }));
    const add = await screen.findByRole<HTMLButtonElement>("button", { name: strings.security.addReady });
    await waitFor(() => {
      expect(add.disabled).toBe(false);
    });
    expect(optionCalls).toBe(2);
  });
});

describe("security page elevation by mail", () => {
  it("shows the mail limit text when no code mail can be sent", async () => {
    stubFetch({
      "GET /api/auth/me": () => json(me("h1")),
      "GET /api/auth/sessions": () => json({ sessions: [] }),
      "GET /api/auth/passkeys": () => json({ passkeys: [] }),
      "POST /api/auth/passkey/register/options": () => json({ error: "elevation_required" }, 403),
      "POST /api/auth/elevate/passkey/options": () => json({ error: "no_passkeys" }, 400),
      "POST /api/auth/elevate/start": () => json({ error: "mail_limit" }, 429),
    });
    await renderAt("/settings/security");
    fireEvent.click(await screen.findByRole("button", { name: strings.security.addPasskey }));
    fireEvent.click(await screen.findByRole("button", { name: strings.security.elevation.mail }));
    expect(await screen.findByText(strings.errors.mailLimit)).toBeTruthy();
    expect(screen.queryByLabelText(strings.security.elevation.codeLabel)).toBeNull();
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

  it("refreshes passkey options before the 5 min server challenge expires", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = stubFetch({
        "GET /api/auth/me": () => json({ error: "unauthorized" }, 401),
        "GET /api/auth/config": () => json({ turnstileSiteKey: "k" }),
        "POST /api/auth/passkey/login/options": () => json({ challengeId: "c", options: { challenge: "x" } }),
      });
      await renderAt("/login");
      await screen.findByRole("button", { name: strings.login.passkey });
      await waitFor(() => {
        expect(calls(f, "POST /api/auth/passkey/login/options")).toHaveLength(1);
      });
      await vi.advanceTimersByTimeAsync(4 * 60_000 + 1_000);
      await waitFor(() => {
        expect(calls(f, "POST /api/auth/passkey/login/options")).toHaveLength(2);
      });
    } finally {
      vi.useRealTimers();
    }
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
    expect(await screen.findByText(strings.code.wrongCode)).toBeTruthy();
    const body = JSON.parse((calls(f, "POST /api/auth/login/verify")[0]?.[1] as RequestInit).body as string) as unknown;
    expect(body).toEqual({ flowId: "f1", code: "123456" });
  });

  async function toCodePage(verify: Handler, purpose: "login" | "register") {
    stubFetch({
      "POST /api/auth/login/password": () => json({ flowId: "f1" }, 202),
      "POST /api/auth/register/start": () => json({ flowId: "f1" }, 202),
      "GET /api/auth/config": () => json({ turnstileSiteKey: "k" }),
      "POST /api/auth/passkey/login/options": () => json({ challengeId: "c", options: { challenge: "x" } }),
      "GET /api/auth/me": () => json({ error: "unauthorized" }, 401),
      [`POST /api/auth/${purpose}/verify`]: verify,
    });
    if (purpose === "login") {
      await renderAt("/login");
      fireEvent.click(await screen.findByRole("button", { name: strings.login.usePassword }));
    } else {
      await renderAt("/register");
    }
    fireEvent.change(await screen.findByLabelText(strings.fields.email), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(strings.fields.password), { target: { value: "correct horse battery" } });
    const submit = screen.getByRole<HTMLButtonElement>("button", { name: purpose === "login" ? strings.login.submit : strings.register.submit });
    await waitFor(() => {
      expect(submit.disabled).toBe(false);
    });
    fireEvent.click(submit);
    fireEvent.change(await screen.findByLabelText(strings.code.label), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: strings.code.submit }));
  }

  it("login: wrong code keeps the user on the page without a restart link", async () => {
    await toCodePage(() => json({ error: "invalid_code" }, 400), "login");
    expect(await screen.findByText(strings.code.wrongCode)).toBeTruthy();
    expect(screen.queryByText(strings.code.invalid)).toBeNull();
    expect(screen.queryByRole("link", { name: strings.code.restart })).toBeNull();
    expect(screen.getByLabelText(strings.code.label)).toBeTruthy();
  });

  it("login: expired flow offers a restart", async () => {
    await toCodePage(() => json({ error: "flow_expired" }, 400), "login");
    expect(await screen.findByText(strings.code.invalid)).toBeTruthy();
    expect(screen.getByRole("link", { name: strings.code.restart })).toBeTruthy();
  });

  it("register: every failure stays collapsed (R8) and offers a restart", async () => {
    await toCodePage(() => json({ error: "invalid_code" }, 400), "register");
    expect(await screen.findByText(strings.code.invalid)).toBeTruthy();
    expect(screen.getByRole("link", { name: strings.code.restart })).toBeTruthy();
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
    expect(await screen.findByText(strings.reset.done)).toBeTruthy();
    expect(screen.getByText(strings.reset.checkDevices)).toBeTruthy();
  });
});
