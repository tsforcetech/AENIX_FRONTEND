import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowRight, CheckCircle2, Circle, EyeOff, LayoutDashboard, Plus } from 'lucide-react';
import { useState } from 'react';
import { liveCustomerNavigation, liveStaffNavigation, liveVendorNavigation } from '@/app/live';
import { filterNav, quickCreateActions } from '@/app/live-menu';
import { HomeDashboardKpis } from '@/features/insights/DashboardPage';
import { DASHBOARDS, dashboardPermission } from '@/features/insights/reporting-api';
import {
  NOTIF,
  PERM as NOTIF_PERM,
  notificationHref,
  useNotifGet,
  type InternalNotification,
} from '@/features/notifications/notifications-api';
import { api } from '@/shared/api/http';
import { userMessageFor } from '@/shared/api/problem-details';
import type { SessionPrincipal } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { formatDateTime, formatRelative } from '@/shared/utils/format';
import { Badge } from '@/shared/ui/Badge';
import {
  activeBankAccounts,
  serverChecks,
  setupProgress,
  setupSteps,
  type Readiness,
  type SetupStep,
} from './getting-started';

type HomeTab = 'dashboard' | 'start' | 'updates';

/** Company name for the greeting; shares the top bar's cached company read (master.company.view). */
function useCompanyName(enabled: boolean) {
  const q = useQuery({
    queryKey: ['master', 'company'],
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => api.get<Record<string, unknown>>('/api/v1/master/company', { signal }),
  });
  const c = enabled ? q.data : undefined;
  return c ? String(c.tradeName || c.legalName || '') || undefined : undefined;
}

/**
 * Real-mode home (UX-002-A): greeting, then Dashboard (key figures, dashboards, modules), Getting started
 * (set-up checklist from the server's readiness report) and Recent updates (the user's notifications).
 * Tabs the user has no data for are not shown.
 */
export function LiveHome({ principal }: { principal: SessionPrincipal }) {
  const can = (code: string) => hasPermission(principal, code);
  const canSetup = principal.actorType === 'staff' && can('master.company.view');
  const canUpdates = principal.actorType === 'staff' && can(NOTIF_PERM.view);
  const company = useCompanyName(canSetup);
  const [tab, setTab] = useState<HomeTab>('dashboard');
  const firstName = principal.displayName.split(/\s+/)[0] || principal.displayName;
  const tabs = [
    { value: 'dashboard', label: 'Dashboard' },
    ...(canSetup ? [{ value: 'start', label: 'Getting started' }] : []),
    ...(canUpdates ? [{ value: 'updates', label: 'Recent updates' }] : []),
  ];
  return (
    <div>
      <header className="mb-5">
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold leading-7 tracking-tight">Hello, {firstName}</h1>
          <p className="truncate text-body-s text-fg-muted">
            {company ?? (principal.roles?.join(', ') || principal.role)}
          </p>
        </div>
      </header>
      {tabs.length > 1 ? (
        <div className="mb-6">
          <Tabs label="Home" value={tab} onChange={(v) => setTab(v as HomeTab)} items={tabs} />
        </div>
      ) : null}
      {tab === 'start' && canSetup ? (
        <GettingStarted principal={principal} />
      ) : tab === 'updates' && canUpdates ? (
        <RecentUpdates />
      ) : (
        <DashboardTab principal={principal} />
      )}
    </div>
  );
}

function DashboardTab({ principal }: { principal: SessionPrincipal }) {
  const can = (code: string) => hasPermission(principal, code);
  const nav =
    principal.actorType === 'customer'
      ? liveCustomerNavigation
      : principal.actorType === 'vendor'
        ? liveVendorNavigation
        : liveStaffNavigation;
  const modules = filterNav(nav, can).filter((g) => g.items.some((i) => i.to !== '/home'));
  const groups = modules.filter((g) => !g.to);
  const singles = modules.filter((g) => g.to && g.to !== '/home');
  const creates = quickCreateActions(modules);
  const dashboards = DASHBOARDS.filter((d) => can(dashboardPermission(d.code)));
  return (
    <div className="space-y-5">
      {principal.actorType === 'staff' ? <HomeDashboardKpis /> : null}
      {modules.length === 0 ? (
        <StatusMessage
          kind="empty"
          title="No screens are open to your account yet"
          description="Ask your administrator for the roles you need."
        />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Your modules" description="Jump straight to the screens you use." />
            <CardBody>
              <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                {groups.map((g) => (
                  <ModuleTile key={g.label} group={g} />
                ))}
              </div>
              {singles.length ? (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-border-subtle pt-4">
                  {singles.map((g) => {
                    const Icon = g.icon!;
                    return (
                      <Link
                        key={g.label}
                        to={g.to!}
                        className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-1.5 text-body-s font-medium text-fg-secondary hover:border-border hover:text-brand"
                      >
                        <Icon aria-hidden="true" className="size-4 text-fg-muted" strokeWidth={1.8} />
                        {g.label}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </CardBody>
          </Card>
          <div className="space-y-5">
            {creates.length ? (
              <Card>
                <CardHeader title="Create" />
                <CardBody className="pt-3">
                  <ul className="-mx-2">
                    {creates.map((c) => (
                      <li key={c.to}>
                        <Link
                          to={c.to}
                          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-body-s font-medium text-fg-secondary hover:bg-surface-muted hover:text-brand"
                        >
                          <Plus aria-hidden="true" className="size-4 text-fg-muted" />
                          {c.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            ) : null}
            {dashboards.length ? (
              <Card>
                <CardHeader title="Dashboards" />
                <CardBody className="pt-3">
                  <ul className="-mx-2">
                    {dashboards.map((d) => (
                      <li key={d.code}>
                        <Link
                          to="/dashboards/$code"
                          params={{ code: d.code }}
                          className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-body-s font-medium text-fg-secondary hover:bg-surface-muted hover:text-brand"
                        >
                          <LayoutDashboard aria-hidden="true" className="size-4 text-fg-muted" />
                          {d.label} dashboard
                        </Link>
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

const TILE_LIMIT = 5;

function ModuleTile({
  group,
}: {
  group: { label: string; icon?: typeof Plus; items: { label: string; to: string }[] };
}) {
  const Icon = group.icon!;
  const id = `home-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const more = group.items.length - TILE_LIMIT;
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-1.5 flex items-center gap-2 text-body-s font-semibold text-fg">
        <Icon aria-hidden="true" className="size-4 text-brand" strokeWidth={1.8} />
        {group.label}
      </h3>
      <ul className="space-y-0.5 pl-6">
        {group.items.slice(0, TILE_LIMIT).map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="text-body-s text-fg-secondary hover:text-brand hover:underline">
              {i.label}
            </Link>
          </li>
        ))}
        {more > 0 ? <li className="text-caption text-fg-muted">+{more} more in the menu</li> : null}
      </ul>
    </section>
  );
}

function GettingStarted({ principal }: { principal: SessionPrincipal }) {
  const can = (code: string) => hasPermission(principal, code);
  const canBank = can('finance.funding_account.select');
  const readiness = useQuery({
    queryKey: ['master', 'setup-readiness'],
    retry: false,
    queryFn: ({ signal }) => api.get<Readiness>('/api/v1/master/setup-readiness', { signal }),
  });
  const bank = useQuery({
    queryKey: ['home', 'company-bank-accounts'],
    enabled: canBank,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<unknown>('/api/v1/accounts/company-bank-accounts?activeOnly=false', { signal }),
  });
  if (readiness.error) return <StatusMessage kind="error" title={userMessageFor(readiness.error)} />;
  if (!readiness.data || (canBank && bank.isPending))
    return <StatusMessage kind="loading" title="Checking your set-up…" />;
  const steps = setupSteps(readiness.data, canBank && bank.data ? activeBankAccounts(bank.data) : undefined);
  const progress = setupProgress(steps);
  return (
    <Card>
      <div className="border-b border-border-subtle p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold">Set up AENIX for your business</h2>
            <p className="mt-0.5 text-body-s text-fg-muted">
              Complete these steps so quotations, jobs and invoices have everything they need.
            </p>
          </div>
          {progress.percent !== undefined ? (
            <p className="text-body-s font-semibold text-fg">
              {progress.percent}% completed
              <span className="ml-1 font-normal text-fg-muted">
                ({progress.done} of {progress.total})
              </span>
            </p>
          ) : null}
        </div>
        {progress.percent !== undefined ? (
          <div
            role="progressbar"
            aria-label="Set-up progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            className="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted"
          >
            <div className="h-full rounded-full bg-success" style={{ width: `${progress.percent}%` }} />
          </div>
        ) : null}
      </div>
      <ol className="divide-y divide-border-subtle">
        {steps.map((s) => (
          <StepRow key={s.key} step={s} can={can} />
        ))}
      </ol>
      <ServerChecks r={readiness.data} />
      <p className="px-5 py-3 text-caption text-fg-muted">
        Checked {formatDateTime(readiness.data.checkedAtUtc)}. The full set-up status is in{' '}
        <Link to="/setup" className="font-medium text-brand hover:underline">
          Company profile &amp; setup status
        </Link>
        .
      </p>
    </Card>
  );
}

const CHECK_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  Completed: 'success',
  Incomplete: 'warning',
  Pending: 'warning',
  Restricted: 'neutral',
};

/** The server's readiness checks with what each still needs (missingPrerequisites, v1.7). */
function ServerChecks({ r }: { r: Readiness }) {
  const checks = serverChecks(r).filter((c) => c.status !== 'Completed');
  if (!checks.length) return null;
  return (
    <section aria-labelledby="readiness-detail" className="border-t border-border-subtle px-5 py-4">
      <h3 id="readiness-detail" className="text-body-s font-semibold">
        Still to finish
      </h3>
      <ul className="mt-2 space-y-2">
        {checks.map((c) => (
          <li key={c.key} className="text-body-s">
            <span className="font-medium">{c.label}</span>{' '}
            <Badge tone={CHECK_TONE[c.status] ?? 'neutral'}>{c.status}</Badge>
            {c.missing.length ? (
              <span className="block text-caption text-fg-muted">Missing: {c.missing.join(', ')}</span>
            ) : c.notes ? (
              <span className="block text-caption text-fg-muted">{c.notes}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StepRow({ step, can }: { step: SetupStep; can: (code: string) => boolean }) {
  const links = step.links.filter((l) => !l.permission || can(l.permission));
  const Icon = step.state === 'done' ? CheckCircle2 : step.state === 'hidden' ? EyeOff : Circle;
  return (
    <li className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon
          aria-hidden="true"
          className={clsx('mt-0.5 size-5 shrink-0', step.state === 'done' ? 'text-success' : 'text-fg-muted')}
          strokeWidth={step.state === 'done' ? 2 : 1.6}
        />
        <div className="min-w-0">
          <p className={clsx('text-body-s font-semibold', step.state === 'done' && 'text-fg-secondary')}>
            {step.title}
            <span className="sr-only">
              {step.state === 'done'
                ? ' (done)'
                : step.state === 'hidden'
                  ? ' (not visible to you)'
                  : ' (to do)'}
            </span>
          </p>
          <p className="text-caption leading-[18px] text-fg-muted">
            {step.state === 'hidden'
              ? 'Not visible with your access — ask an administrator to check this step.'
              : step.description}
          </p>
        </div>
      </div>
      {links.length && step.state !== 'hidden' ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 pl-8 sm:pl-0">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="inline-flex items-center gap-1 text-body-s font-medium text-brand hover:underline"
            >
              {l.label}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function RecentUpdates() {
  const list = useNotifGet<InternalNotification[]>(NOTIF, true, { page: 1, pageSize: 15 });
  if (list.isError) return <StatusMessage kind="error" title={userMessageFor(list.error)} />;
  if (!list.data) return <StatusMessage kind="loading" title="Loading recent updates…" />;
  if (!list.data.length)
    return (
      <StatusMessage
        kind="empty"
        title="Nothing new"
        description="Approvals, assignments and other updates for you will appear here."
      />
    );
  return (
    <Card>
      <ul aria-label="Recent updates" className="divide-y divide-border-subtle">
        {list.data.map((n) => {
          const href = notificationHref(n);
          const body = (
            <>
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-body-s font-semibold text-fg">
                  {n.title}
                  {n.isRead ? null : <span className="sr-only"> (unread)</span>}
                </span>
                <span className="shrink-0 text-caption text-fg-muted">{formatRelative(n.createdAtUtc)}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-body-s text-fg-muted">{n.message}</span>
            </>
          );
          return (
            <li key={n.id} className="flex gap-3 px-5 py-3.5">
              <span
                aria-hidden="true"
                className={clsx('mt-1.5 size-2 shrink-0 rounded-full', n.isRead ? 'bg-border' : 'bg-brand')}
              />
              {href ? (
                <Link to={href} className="block min-w-0 flex-1 hover:[&_span:first-child]:text-brand">
                  {body}
                </Link>
              ) : (
                <div className="min-w-0 flex-1">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="border-t border-border-subtle px-5 py-3">
        <Link to="/notifications" className="text-body-s font-medium text-brand hover:underline">
          View all notifications
        </Link>
      </div>
    </Card>
  );
}
