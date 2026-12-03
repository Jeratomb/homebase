import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { EmptyState } from "@/core/ui/EmptyState";
import { AppShell } from "./AppShell";
import { strings } from "./strings";
import type { ClientModule } from "./types";

export function createAppRouter(modules: ClientModule[], history?: RouterHistory) {
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const m of modules) {
    if (ids.has(m.id)) throw new Error(`duplicate module id: ${m.id}`);
    if (paths.has(m.path)) throw new Error(`duplicate module path: ${m.path}`);
    ids.add(m.id);
    paths.add(m.path);
  }
  const sorted = [...modules].sort((a, b) => a.navOrder - b.navOrder);
  const first = sorted[0];

  const rootRoute = createRootRoute({
    component: () => <AppShell modules={sorted} />,
    notFoundComponent: () => <EmptyState title={strings.appName} text={strings.notFound} />,
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    beforeLoad: () => {
      // TanStack Router redirects are thrown by design.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      if (first) throw redirect({ to: first.path, replace: true });
    },
    component: () => <EmptyState title={strings.appName} text={strings.noModules} />,
  });

  const moduleRoutes = sorted.map((m) => {
    const Page = m.component;
    return createRoute({
      getParentRoute: () => rootRoute,
      path: m.path,
      component: () => <Page />,
    });
  });

  const routeTree = rootRoute.addChildren([indexRoute, ...moduleRoutes]);
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}
