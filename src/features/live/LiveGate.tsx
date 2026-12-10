import { Navigate, Outlet, useRouterState } from '@tanstack/react-router';
import { liveAliasFor, liveRouteFor } from '@/app/live';
import { PROTOTYPE_MODE } from '@/prototype/config';
import type { SessionPrincipal } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { LiveHome } from './LiveHome';

/** Portal dashboards are API-wired pages (FE-INT-07-E); only the staff home is the generic landing. */
const HOME_PATHS = new Set(['/home']);

/**
 * Real mode route gate: only API-wired screens render. A prototype screen is never shown on
 * real data (FE-INT-01 §5 "no mock production fallback"). Permission checks here are UX only.
 */
export function LiveGate({ principal }: { principal: SessionPrincipal }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (PROTOTYPE_MODE) return <Outlet />;
  const route = liveRouteFor(pathname);
  if (!route) {
    const alias = liveAliasFor(pathname);
    if (alias) return <Navigate to={alias} replace />;
    return (
      <div>
        <PageHeader title="Not connected yet" />
        <StatusMessage
          kind="empty"
          title="This screen is not yet connected to the AENIX server"
          description="It becomes available here as soon as its integration is verified. Use the menu for the screens that are connected."
        />
      </div>
    );
  }
  if (
    !route.actors.includes(principal.actorType) ||
    (route.permission && !hasPermission(principal, route.permission))
  ) {
    return (
      <div>
        <PageHeader title="Access denied" />
        <StatusMessage kind="denied" title="You do not have access to this screen" />
      </div>
    );
  }
  if (HOME_PATHS.has(pathname.replace(/\/+$/, ''))) return <LiveHome principal={principal} />;
  return <Outlet />;
}
