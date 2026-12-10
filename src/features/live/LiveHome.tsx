import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { liveCustomerNavigation, liveStaffNavigation, liveVendorNavigation } from '@/app/live';
import { HomeDashboardKpis } from '@/features/insights/DashboardPage';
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

const slug = (label: string) => `home-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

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
  // The screens this user can open, grouped as in the menu (no requirement codes: those are for the team).
  const groups = nav
    .map((g) => ({
      label: g.label,
      items: g.items
        .filter((i) => !i.pending && !['/home', '/portal', '/vendor-portal'].includes(i.to))
        .filter((i) => !i.permission || hasPermission(principal, i.permission)),
    }))
    .filter((g) => g.items.length > 0);
  const config = getRuntimeConfig();
  return (
    <div>
      <PageHeader
        title={`Welcome, ${principal.displayName}`}
        description={`${principal.roles?.join(', ') || principal.role} · ${principal.email}`}
      />
      <div className="space-y-4">
        {principal.actorType === 'staff' ? <HomeDashboardKpis /> : null}
        <Card>
          <CardBody>
            <h2 className="text-[15px] font-semibold">Your screens</h2>
            {groups.length ? (
              <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {groups.map((g) => (
                  <section key={g.label} aria-labelledby={slug(g.label)}>
                    <h3
                      id={slug(g.label)}
                      className="mb-2 text-caption font-semibold uppercase tracking-wide text-fg-muted"
                    >
                      {g.label}
                    </h3>
                    <ul className="space-y-1">
                      {g.items.map((i) => (
                        <li key={i.to}>
                          <Link
                            to={i.to}
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-body-s font-medium text-fg hover:bg-surface-muted hover:text-brand"
                          >
                            <i.icon aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                            {i.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-body-s text-fg-muted">
                No screens are open to your account yet. Ask your administrator for the roles you need.
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="text-[15px] font-semibold">About this system</h2>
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
