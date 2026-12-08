import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { LIVE_ROUTES } from '@/app/live';
import { liveCustomerNavigation, liveStaffNavigation, liveVendorNavigation } from '@/app/live';
import { api } from '@/shared/api/http';
import type { SessionPrincipal } from '@/shared/auth/session';
import { getRuntimeConfig } from '@/shared/config/runtime';
import { hasPermission } from '@/shared/permissions/permissions';
import { Card, CardBody } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';

/** GET /api/v1/meta/version (TechnicalEndpoints). Anonymous build metadata. */
interface VersionInfo {
  application: string;
  version: string;
  environment: string;
  timestampUtc: string;
}

/** Real-mode landing page: who is signed in, which server, which screens are connected. */
export function LiveHome({ principal }: { principal: SessionPrincipal }) {
  const version = useQuery({
    queryKey: ['meta', 'version'],
    queryFn: ({ signal }) => api.get<VersionInfo>('/api/v1/meta/version', { signal }),
    staleTime: 5 * 60_000,
  });
  const nav =
    principal.actorType === 'customer'
      ? liveCustomerNavigation
      : principal.actorType === 'vendor'
        ? liveVendorNavigation
        : liveStaffNavigation;
  const connected = nav
    .flatMap((g) => g.items)
    .filter((i) => !i.pending && !['/home', '/portal', '/vendor-portal'].includes(i.to))
    .filter((i) => !i.permission || hasPermission(principal, i.permission));
  const config = getRuntimeConfig();
  return (
    <div>
      <PageHeader
        title={`Welcome, ${principal.displayName}`}
        description={`${principal.roles?.join(', ') || principal.role} · ${principal.email}`}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardBody>
            <h2 className="text-[15px] font-semibold">Connected screens</h2>
            {connected.length ? (
              <ul className="mt-3 space-y-2">
                {connected.map((i) => (
                  <li key={i.to}>
                    <Link to={i.to} className="font-medium text-brand hover:underline">
                      {i.label}
                    </Link>
                    <span className="ml-2 text-caption text-fg-muted">
                      {LIVE_ROUTES.find((r) => r.path === i.to)?.ids.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-body-s text-fg-muted">
                No screens are connected for your account yet. More modules are being connected to the AENIX
                server.
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="text-[15px] font-semibold">Server</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-s">
              <dt className="text-fg-muted">API</dt>
              <dd className="break-all">{config.apiBaseUrl}</dd>
              <dt className="text-fg-muted">Configured environment</dt>
              <dd>{config.environment}</dd>
              <dt className="text-fg-muted">Server build</dt>
              <dd>
                {version.data
                  ? `${version.data.application} ${version.data.version} (${version.data.environment})`
                  : version.isError
                    ? 'Unavailable'
                    : 'Loading…'}
              </dd>
            </dl>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
