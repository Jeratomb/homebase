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
