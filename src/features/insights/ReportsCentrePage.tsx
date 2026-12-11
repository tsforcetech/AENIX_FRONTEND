import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';
import {
  BookOpenText,
  CalendarClock,
  ChevronRight,
  FileBarChart2,
  Home,
  LayoutDashboard,
  Lock,
  Star,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ReportError } from './insights-ui';
import {
  DASHBOARDS,
  dashboardPermission,
  PERM,
  useCatalogue,
  type ReportCatalogueItem,
} from './reporting-api';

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

/** Special views in the left panel (catalogue modules are the other values of `area`). */
const FAVOURITES = 'Favourites';
const DASHBOARD_VIEW = 'Dashboards';

/** Favourite report codes: a per-browser UI preference (no API exists). Guarded: storage may be unavailable. */
const FAV_KEY = 'aenix.ui.report-favourites';
export function readFavourites(): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(FAV_KEY) ?? '[]');
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(x)).slice(0, 200)
      : [];
  } catch {
    return [];
  }
}
function writeFavourites(codes: string[]) {
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify(codes));
  } catch {
    /* not remembered */
  }
}

/** Every word must appear in the report's name, description or category. */
export function matchesReport(r: ReportCatalogueItem, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = `${r.displayName} ${r.description} ${areaLabel(r.module)}`.toLowerCase();
  return words.every((w) => text.includes(w));
}

interface Row {
  key: string;
  name: string;
  description: string;
  category: string;
  /** Route to open; undefined when the user cannot open it. */
  open?: { to: '/reports/$reportCode'; code: string } | { to: '/dashboards/$code'; code: string };
  badge?: { tone: 'warning' | 'neutral'; text: string };
  /** The user lacks the report's permission (FE-05): shown with a lock, not as an error. */
  locked?: boolean;
  favourite?: boolean;
}

/**
 * Reports centre (UX-002-A layout over FE-INT-07-C): left panel with Home, Favourites, scheduled reports,
 * exceptions and the catalogue's categories (plus Dashboards); right, a searchable table of reports.
 * Running a report opens the existing runner.
 */
export function ReportsCentrePage() {
  const { principal } = useSession();
  const search = useSearch({ strict: false }) as ReportsSearch;
  const navigate = useNavigate();
  const q = search.q ?? '';
  const view = search.area ?? 'All';
  const cat = useCatalogue();
  const [favs, setFavs] = useState<string[]>(readFavourites);
  const setSearch = (next: ReportsSearch) =>
    void navigate({
      to: '/reports',
      search: { q: next.q || undefined, area: next.area && next.area !== 'All' ? next.area : undefined },
      replace: true,
    });
  const toggleFav = (code: string) => {
    const next = favs.includes(code) ? favs.filter((c) => c !== code) : [...favs, code];
    writeFavourites(next);
    setFavs(next);
  };

  const active = useMemo(() => (cat.data ?? []).filter((r) => r.isActive), [cat.data]);
  const areas = useMemo(() => [...new Set(active.map((r) => r.module))], [active]);
  const dashboards = DASHBOARDS.filter((d) => hasPermission(principal, dashboardPermission(d.code)));

  const reportRow = (r: ReportCatalogueItem): Row => {
    const allowed = canRun(principal, r);
    return {
      key: r.reportCode,
      name: r.displayName,
      description:
        r.isRestricted && r.restrictionReason
          ? r.restrictionReason
          : !allowed
            ? `${r.description} Ask your administrator for access.`
            : r.description,
      locked: !r.isRestricted && !allowed,
      category: areaLabel(r.module),
      open: r.isRestricted || !allowed ? undefined : { to: '/reports/$reportCode', code: r.reportCode },
      badge: r.isRestricted
        ? { tone: 'warning', text: 'Not available' }
        : !allowed
          ? { tone: 'neutral', text: 'No access' }
          : undefined,
      favourite: favs.includes(r.reportCode),
    };
  };
  const dashboardRows: Row[] = dashboards
    .map((d) => ({
      key: `dash-${d.code}`,
      name: `${d.label} dashboard`,
      description: 'Key figures and charts for this area, with period comparison.',
      category: DASHBOARD_VIEW,
      open: { to: '/dashboards/$code' as const, code: d.code },
    }))
    .filter((d) => {
      const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return words.every((w) => `${d.name} ${d.category}`.toLowerCase().includes(w));
    });

  const rows: Row[] =
    view === DASHBOARD_VIEW
      ? dashboardRows
      : [
          ...active
            .filter((r) =>
              view === 'All' ? true : view === FAVOURITES ? favs.includes(r.reportCode) : r.module === view,
            )
            .filter((r) => matchesReport(r, q))
            .map(reportRow),
          ...(view === 'All' && q ? dashboardRows : []),
        ];
  const title =
    view === 'All'
      ? 'All reports'
      : view === FAVOURITES
        ? 'Favourite reports'
        : view === DASHBOARD_VIEW
          ? 'Dashboards'
          : areaLabel(view);

  const navItem = (value: string, label: string, Icon: LucideIcon | null, count?: number) => {
    const on = view === value;
    return (
      <li key={value}>
        <button
          type="button"
          aria-current={on ? 'true' : undefined}
          onClick={() => setSearch({ q, area: value })}
          className={clsx(
            'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-body-s transition-colors',
            on
              ? 'bg-brand font-medium text-brand-fg'
              : 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
          )}
        >
          {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.8} /> : null}
          <span className={clsx('min-w-0 flex-1 truncate', !Icon && 'pl-[26px]')}>{label}</span>
          {count !== undefined ? (
            <span className={clsx('text-caption tabular-nums', on ? 'text-brand-fg/80' : 'text-fg-muted')}>
              {count}
            </span>
          ) : null}
        </button>
      </li>
    );
  };
  const linkItem = (to: string, label: string, Icon: LucideIcon) => (
    <li key={to}>
      <Link
        to={to}
        className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-body-s text-fg-secondary hover:bg-surface-muted hover:text-fg"
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.8} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <ChevronRight aria-hidden="true" className="size-3.5 text-fg-muted" />
      </Link>
    </li>
  );

  return (
    <div>
      <PageHeader title="Reports" description="Find a report, open it, then filter, export or schedule it." />
      {cat.error ? (
        <ReportError error={cat.error} />
      ) : !cat.data ? (
        <StatusMessage kind="loading" title="Loading reports…" />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Report categories" className="space-y-4 lg:sticky lg:top-20">
            <ul className="space-y-0.5">
              {navItem('All', 'Home', Home, active.length)}
              {navItem(
                FAVOURITES,
                'Favourites',
                Star,
                active.filter((r) => favs.includes(r.reportCode)).length,
              )}
            </ul>
            <ul className="space-y-0.5 border-t border-border-subtle pt-3">
              {hasPermission(principal, PERM.schedulesView)
                ? linkItem('/reports/schedules', 'Scheduled reports', CalendarClock)
                : null}
              {hasPermission(principal, PERM.exceptions)
                ? linkItem('/reports/exceptions', 'Management exceptions', TriangleAlert)
                : null}
              {linkItem('/reports/kpis', 'KPI definitions', BookOpenText)}
              {linkItem('/finance/reports', 'Financial reports', FileBarChart2)}
            </ul>
            <div className="border-t border-border-subtle pt-3">
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted">
                Categories
              </p>
              <ul className="space-y-0.5">
                {areas.map((m) =>
                  navItem(m, areaLabel(m), null, active.filter((r) => r.module === m).length),
                )}
                {dashboards.length ? navItem(DASHBOARD_VIEW, 'Dashboards', null, dashboards.length) : null}
              </ul>
            </div>
          </nav>
          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
              <h2 className="text-[15px] font-semibold">{title}</h2>
              <SearchInput
                value={q}
                onChange={(v: string) => setSearch({ q: v, area: view })}
                placeholder="Search reports"
                label="Search reports"
                className="w-full sm:w-72"
              />
            </div>
            {rows.length === 0 ? (
              <div className="p-4">
                <StatusMessage
                  kind="empty"
                  title={
                    view === FAVOURITES && !q
                      ? 'No favourite reports yet'
                      : q
                        ? 'No reports match your search'
                        : 'No reports here'
                  }
                  description={
                    view === FAVOURITES && !q
                      ? 'Select the star next to a report to keep it here.'
                      : 'Try another word, or choose Home to see every report.'
                  }
                />
              </div>
            ) : (
              <table aria-label={title} className="w-full text-left text-body-s">
                <thead className="bg-canvas text-caption font-semibold uppercase tracking-wide text-fg-muted">
                  <tr>
                    <th scope="col" className="w-10 py-2.5 pl-4">
                      <span className="sr-only">Favourite</span>
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Report name
                    </th>
                    <th scope="col" className="hidden px-3 py-2.5 md:table-cell">
                      Category
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {rows.map((r) => (
                    <tr key={r.key} className="align-top hover:bg-canvas">
                      <td className="py-3 pl-4">
                        {r.key.startsWith('dash-') ? null : (
                          <button
                            type="button"
                            aria-pressed={r.favourite}
                            aria-label={`Favourite: ${r.name}`}
                            title={r.favourite ? 'Remove from favourites' : 'Add to favourites'}
                            onClick={() => toggleFav(r.key)}
                            className="-m-1 grid size-7 place-items-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-warning"
                          >
                            <Star
                              aria-hidden="true"
                              className={clsx('size-4', r.favourite && 'fill-current text-warning')}
                            />
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {r.open?.to === '/dashboards/$code' ? (
                            <LayoutDashboard aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                          ) : null}
                          {r.open ? (
                            r.open.to === '/dashboards/$code' ? (
                              <Link
                                to="/dashboards/$code"
                                params={{ code: r.open.code }}
                                className="font-medium text-brand hover:underline"
                              >
                                {r.name}
                              </Link>
                            ) : (
                              <Link
                                to="/reports/$reportCode"
                                params={{ reportCode: r.open.code }}
                                className="font-medium text-brand hover:underline"
                              >
                                {r.name}
                              </Link>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-fg">
                              {r.locked ? (
                                <Lock
                                  aria-label="Locked"
                                  role="img"
                                  className="size-3.5 shrink-0 text-fg-muted"
                                />
                              ) : null}
                              {r.name}
                            </span>
                          )}
                          {r.badge ? <RowBadge badge={r.badge} /> : null}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-caption leading-[18px] text-fg-muted">
                          {r.description}
                        </p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-3 pr-4 text-fg-secondary md:table-cell">
                        {r.category}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function RowBadge({ badge }: { badge: NonNullable<Row['badge']> }) {
  return <Badge tone={badge.tone}>{badge.text}</Badge>;
}
