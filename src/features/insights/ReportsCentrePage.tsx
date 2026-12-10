import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowRight, Lock } from 'lucide-react';
import { useMemo } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { basisLabel, ReportError } from './insights-ui';
import { PERM, useCatalogue, type ReportCatalogueItem } from './reporting-api';

/** Plain names for catalogue modules (areas). */
export const AREA_LABEL: Record<string, string> = {
  Commercial: 'Sales & customers',
  Operations: 'Jobs & operations',
  Procurement: 'Purchasing',
  Fleet: 'Fleet',
  Warehouse: 'Warehouse',
  Billing: 'Billing',
  Finance: 'Finance',
  Exceptions: 'Exceptions',
};
export const areaLabel = (m: string) => AREA_LABEL[m] ?? m;

export function canRun(principal: Parameters<typeof hasPermission>[0], r: ReportCatalogueItem) {
  return (
    hasPermission(principal, r.requiredPermission) &&
    (!r.secondaryPermission || hasPermission(principal, r.secondaryPermission))
  );
}

export interface ReportsSearch {
  q?: string;
  area?: string;
}

/** Reports centre: the server catalogue grouped by area, with search. */
export function ReportsCentrePage() {
  const { principal } = useSession();
  const search = useSearch({ strict: false }) as ReportsSearch;
  const navigate = useNavigate();
  const q = search.q ?? '';
  const area = search.area ?? 'All';
  const cat = useCatalogue();
  const setSearch = (next: ReportsSearch) =>
    void navigate({
      to: '/reports',
      search: { q: next.q || undefined, area: next.area && next.area !== 'All' ? next.area : undefined },
      replace: true,
    });

  const active = useMemo(() => (cat.data ?? []).filter((r) => r.isActive), [cat.data]);
  const areas = useMemo(() => [...new Set(active.map((r) => r.module))], [active]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return active.filter(
      (r) =>
        (area === 'All' || r.module === area) &&
        words.every((w) =>
          `${r.displayName} ${r.description} ${areaLabel(r.module)}`.toLowerCase().includes(w),
        ),
    );
  }, [active, area, q]);
  const groups = areas
    .map((m) => ({ module: m, items: shown.filter((r) => r.module === m) }))
    .filter((g) => g.items.length);

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Run a report, filter it, export it or schedule it. Figures and totals come straight from the server."
        actions={
          <>
            {hasPermission(principal, PERM.exceptions) ? (
              <ButtonLink to="/reports/exceptions" variant="secondary" size="sm">
                Management exceptions
              </ButtonLink>
            ) : null}
            <ButtonLink to="/reports/kpis" variant="secondary" size="sm">
              KPI definitions
            </ButtonLink>
            {hasPermission(principal, PERM.schedulesView) ? (
              <ButtonLink to="/reports/schedules" variant="secondary" size="sm">
                Scheduled reports
              </ButtonLink>
            ) : null}
          </>
        }
      />
      {cat.error ? (
        <ReportError error={cat.error} />
      ) : !cat.data ? (
        <StatusMessage kind="loading" title="Loading reports…" />
      ) : (
        <div className="space-y-5">
          <div className="space-y-3">
            <SearchInput
              value={q}
              onChange={(v: string) => setSearch({ q: v, area })}
              placeholder="Search reports…"
              label="Search reports"
            />
            <Tabs
              label="Report areas"
              value={area}
              onChange={(v) => setSearch({ q, area: v })}
              items={[
                { value: 'All', label: 'All areas', count: active.length },
                ...areas.map((m) => ({
                  value: m,
                  label: areaLabel(m),
                  count: active.filter((r) => r.module === m).length,
                })),
              ]}
            />
          </div>
          {groups.length === 0 ? (
            <StatusMessage
              kind="empty"
              title="No reports match your search"
              description="Try another word, or choose All areas."
            />
          ) : (
            groups.map((g) => (
              <section key={g.module} aria-labelledby={`area-${g.module}`} className="space-y-3">
                <h2 id={`area-${g.module}`} className="text-title-s font-semibold">
                  {areaLabel(g.module)}
                </h2>
                {g.module === 'Finance' ? (
                  <p className="text-body-s text-fg-muted">
                    Financial statements, receivables, payables and VAT also have their own pages in{' '}
                    <Link to="/finance/reports" className="font-medium text-brand hover:underline">
                      Financial reports
                    </Link>
                    .
                  </p>
                ) : null}
                <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {g.items.map((r) => {
                    const allowed = canRun(principal, r);
                    const blocked = r.isRestricted || !allowed;
                    return (
                      <li key={r.reportCode}>
                        <Card className="h-full">
                          <CardBody className="flex h-full flex-col gap-2">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-body font-semibold">
                                {blocked ? (
                                  r.displayName
                                ) : (
                                  <Link
                                    to="/reports/$reportCode"
                                    params={{ reportCode: r.reportCode }}
                                    className="hover:text-brand hover:underline"
                                  >
                                    {r.displayName}
                                  </Link>
                                )}
                              </h3>
                              {r.isRestricted ? (
                                <Badge tone="warning">Not available</Badge>
                              ) : !allowed ? (
                                <Badge tone="neutral">
                                  <Lock aria-hidden="true" className="mr-1 inline size-3" />
                                  No access
                                </Badge>
                              ) : null}
                            </div>
                            <p className="flex-1 text-body-s text-fg-muted">
                              {r.isRestricted && r.restrictionReason ? r.restrictionReason : r.description}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-fg-muted">
                              <span>{basisLabel(r.basis)}</span>
                              {!blocked ? (
                                <Link
                                  to="/reports/$reportCode"
                                  params={{ reportCode: r.reportCode }}
                                  className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                                  aria-label={`Open ${r.displayName}`}
                                >
                                  Open <ArrowRight aria-hidden="true" className="size-3.5" />
                                </Link>
                              ) : null}
                            </div>
                          </CardBody>
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
