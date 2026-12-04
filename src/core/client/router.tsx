import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { EmptyState } from "@/core/ui/EmptyState";
import { AppShell } from "./AppShell";
import { ApiError } from "./api";
import { LoadError } from "./auth/LoadError";
import { ME_KEY, meQueryOptions, type MeResponse } from "./auth/api";
import { HOUSEHOLDLESS_PATHS, PUBLIC_PATHS } from "./auth/paths";
import { CodePage } from "./auth/CodePage";
import { ForgotPage } from "./auth/ForgotPage";
import { LoginPage } from "./auth/LoginPage";
import { NoHouseholdPage } from "./auth/NoHouseholdPage";
import { PasskeySetupPage } from "./auth/PasskeySetupPage";
import { RegisterPage } from "./auth/RegisterPage";
import { ResetPage } from "./auth/ResetPage";
import { SecurityPage } from "./auth/SecurityPage";
import { strings } from "./strings";
import type { ClientModule } from "./types";

const searchNext = (s: Record<string, unknown>): { next?: string } =>
  typeof s["next"] === "string" ? { next: s["next"] } : {};

/** Without a queryClient the session gate is off (used by layout-only tests). */
export function createAppRouter(modules: ClientModule[], history?: RouterHistory, queryClient?: QueryClient) {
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
    beforeLoad: async ({ location }) => {
      if (!queryClient || PUBLIC_PATHS.has(location.pathname)) return;
      let me: MeResponse;
      try {
        me = await queryClient.query(meQueryOptions());
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          // Drop the cached failure so the next visit after login asks again.
          queryClient.removeQueries({ queryKey: ME_KEY });
          const next = location.href;
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw redirect({ to: "/login", search: next === "/" ? {} : { next }, replace: true });
        }
        // Network blip or 5xx: keep working with the last known session if there is one.
        const cached = queryClient.getQueryData(meQueryOptions().queryKey);
        if (!cached) throw err;
        me = cached;
      }
      if (me.user.householdId === null && !HOUSEHOLDLESS_PATHS.has(location.pathname)) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error
        throw redirect({ to: "/no-household", replace: true });
      }
    },
    component: () => <AppShell modules={sorted} />,
    errorComponent: ({ reset }) => <LoadError onRetry={reset} />,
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

  const page = (path: string, component: () => React.JSX.Element, withNext = false) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component,
      ...(withNext ? { validateSearch: searchNext } : {}),
    });
  const authRoutes = [
    page("/login", LoginPage, true),
    page("/register", RegisterPage),
    page("/verify", CodePage, true),
    page("/forgot", ForgotPage),
    page("/reset", ResetPage),
    page("/passkey-setup", PasskeySetupPage),
    page("/settings/security", SecurityPage),
    page("/no-household", NoHouseholdPage),
  ];

  const routeTree = rootRoute.addChildren([indexRoute, ...authRoutes, ...moduleRoutes]);
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}
