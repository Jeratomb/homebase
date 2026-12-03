import { apiFetch } from "@/core/client/api";

// Browser-only globals: compiling this in the worker project fails on `document`.
export const title = (): string => document.title;
export const load = (): Promise<Response> => apiFetch("/api/layout");
