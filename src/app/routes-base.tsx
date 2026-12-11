import { Navigate, createRootRoute, createRoute, useRouterState } from '@tanstack/react-router';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { RequireSession } from '@/shared/auth/RequireSession';
import { AppShell } from '@/shared/layout/AppShell';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { liveAliasFor } from './live';
import { RootLayout } from './RootLayout';

/**
 * Unknown address: an older address with no route of its own (e.g. /accounts/journals, FE-02) goes to its
 * connected screen; anything else is "Page not found". Prototype builds keep their own routes.
 */
function NotFound() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const alias = PROTOTYPE_MODE ? undefined : liveAliasFor(pathname);
  if (alias) return <Navigate to={alias} replace />;
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <StatusMessage kind="empty" title="Page not found" description="The requested page does not exist." />
    </div>
  );
}

export const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

/**
 * Every staff/portal screen mounts under this pathless, deny-by-default layout.
 * Without an authenticated session nothing below it renders.
 */
export const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  component: () => <RequireSession>{(principal) => <AppShell principal={principal} />}</RequireSession>,
});

export type AppParentRoute = typeof appLayoutRoute;

/** URL search state for list pages (page, status tab, search text). */
export interface ListSearch {
  page?: number;
  status?: string;
  q?: string;
}

export function validateListSearch(search: Record<string, unknown>): ListSearch {
  const page = Number(search.page);
  return {
    page: Number.isInteger(page) && page > 1 ? page : undefined,
    status: typeof search.status === 'string' && search.status !== 'All' ? search.status : undefined,
    q: typeof search.q === 'string' && search.q.trim() ? search.q.slice(0, 100) : undefined,
  };
}
