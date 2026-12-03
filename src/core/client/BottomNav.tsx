import { Link } from "@tanstack/react-router";
import type { ClientModule } from "./types";
import { strings } from "./strings";

export function BottomNav({ modules }: { modules: ClientModule[] }) {
  const sorted = [...modules].sort((a, b) => a.navOrder - b.navOrder);
  return (
    <nav
      aria-label={strings.nav}
      className="fixed inset-x-0 bottom-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-3xl">
        {sorted.map((m) => (
          <li key={m.id} className="flex-1">
            <Link
              to={m.path}
              className="flex flex-col items-center gap-1 px-2 py-2 text-xs text-text-muted aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              <m.icon className="size-6" />
              <span>{m.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
