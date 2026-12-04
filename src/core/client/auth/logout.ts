import type { QueryClient } from "@tanstack/react-query";
import { ME_KEY, postJson } from "./api";

/** Logs out (or reacts to a revoked current session) and drops all cached account data. */
export async function logout(qc: QueryClient, navigate: (o: { to: string; replace: boolean }) => Promise<void>, call = true) {
  if (call) {
    try {
      await postJson("/api/auth/logout");
    } catch {
      // Already logged out (401) or offline: the local state is cleared either way.
    }
  }
  qc.removeQueries({ queryKey: ME_KEY });
  qc.removeQueries({ queryKey: ["auth"] });
  await navigate({ to: "/login", replace: true });
}
