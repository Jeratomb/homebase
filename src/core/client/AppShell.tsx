import { Outlet, useRouterState } from "@tanstack/react-router";
import { BARE_PATHS } from "./auth/paths";
import { BottomNav } from "./BottomNav";
import type { ClientModule } from "./types";

export function AppShell({ modules }: { modules: ClientModule[] }) {
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const bare = BARE_PATHS.has(pathname);
  return (
    <div className="min-h-dvh bg-bg text-text">
      <main className="pb-24">
        <Outlet />
      </main>
      {!bare && <BottomNav modules={modules} />}
    </div>
  );
}
