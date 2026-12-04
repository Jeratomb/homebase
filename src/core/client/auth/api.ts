import { queryOptions } from "@tanstack/react-query";
import { ApiError, apiFetch } from "../api";
import { strings } from "./strings";

// Client-side mirror of the server shapes (client code must not import core/auth).
export type MeUser = { id: string; email: string; isSystemAdmin: boolean; householdId: string | null; role: string | null };
export type MeResponse = { user: MeUser; elevatedUntil: number | null };
export type SessionItem = { id: string; deviceLabel: string; createdAt: number; lastSeenDay: number; current: boolean };
export type PasskeyItem = { id: string; deviceLabel: string; createdAt: number; lastUsedAt: number | null };
export type OptionsResponse<T> = { challengeId: string; options: T };

export const ME_KEY = ["auth", "me"] as const;

export async function getJson<T>(path: string): Promise<T> {
  return (await apiFetch(path)).json() as Promise<T>;
}

export async function postJson<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await apiFetch(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await res.text();
  return (text === "" ? undefined : JSON.parse(text)) as T;
}

export const meQueryOptions = () =>
  queryOptions({ queryKey: ME_KEY, queryFn: () => getJson<MeResponse>("/api/auth/me"), staleTime: 60_000 });

/** User-facing text for a failed call. Raw server codes are never shown. */
export function errorText(e: unknown, fallback: string = strings.errors.generic): string {
  if (e instanceof ApiError) {
    if (e.code === "mail_limit") return strings.errors.mailLimit;
    if (e.status === 429) return strings.errors.rateLimited;
    if (e.code === "mail_unavailable") return strings.errors.mailUnavailable;
    if (e.code === "turnstile_failed") return strings.errors.turnstileFailed;
    if (e.code === "password_too_short") return strings.errors.passwordTooShort;
    if (e.code === "password_pwned") return strings.errors.passwordPwned;
    return fallback;
  }
  if (e instanceof TypeError) return strings.errors.network;
  return fallback;
}

export function isCancelled(e: unknown): boolean {
  return e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError");
}

// The flowId lives in memory only: no URL, no storage (design 4.3).
type Flow = { flowId: string; purpose: "register" | "login" };
let currentFlow: Flow | null = null;
export const setFlow = (f: Flow | null) => {
  currentFlow = f;
};
export const getFlow = () => currentFlow;
