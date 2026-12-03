import { Outlet } from "@tanstack/react-router";
import { BottomNav } from "./BottomNav";
import type { ClientModule } from "./types";

export function AppShell({ modules }: { modules: ClientModule[] }) {
  return (
    <div className="min-h-dvh bg-bg text-text">
      <main className="pb-24">
        <Outlet />
      </main>
      <BottomNav modules={modules} />
    </div>
  );
}
