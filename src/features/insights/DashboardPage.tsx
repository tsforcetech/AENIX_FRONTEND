import { Link, useParams } from '@tanstack/react-router';
import clsx from 'clsx';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Lock, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime, formatNumber } from '@/shared/utils/format';
import { SeriesChart } from './DashCharts';
import { ReportError, reportErrorText } from './insights-ui';
import {
  DASHBOARDS,
  dashboardPermission,
  preferenceState,
  reportingApi,
  rptKey,
  useDashboard,
  usePreference,
  useReportingWrite,
  type KpiCard,
} from './reporting-api';
import {
  COMPARISON_PRESETS,
  dashboardEmptyState,
  DATE_PRESETS,
  frontendRoute,
  movementTone,
  parseLayout,
  presetRange,
  restrictedNotice,
  toNumber,
} from './report-logic';

const NOT_LOADED = Symbol('not loaded');

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** One KPI card. Unavailable and restricted values are said in words, never shown as 0, NaN or ∞. */
export function KpiTile({ k }: { k: KpiCard }) {
  const pct = toNumber(k.percentageVariance);
  const tone = movementTone(k.direction, k.favorableDirection);
  const available = k.availabilityStatus === 'Available' || k.availabilityStatus === 'Empty';
  const drill = k.drillDownAvailable
    ? frontendRoute(k.drillDownRoute ?? (k.drillDownReportCode ? `/reports/${k.drillDownReportCode}` : null))
    : undefined;
  return (
    <div className="flex h-full flex-col rounded-xl border border-border-subtle bg-surface p-5 shadow-card">
      <p className="text-body-s font-medium text-fg-muted">{k.name}</p>
      <p className="mt-2 text-[24px] font-semibold leading-8 tracking-tight tabular-nums">
        {k.availabilityStatus === 'Restricted'
          ? 'No access'
          : k.availabilityStatus === 'Unavailable'
            ? 'Not available'
            : k.formattedValue || '—'}
      </p>
      {available && pct != null && k.direction && k.direction !== 'Unavailable' ? (
        <p className="mt-1 flex items-center gap-1 text-caption text-fg-muted">
          <span
            className={clsx(
              'inline-flex items-center gap-0.5 font-semibold',
              tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-danger' : 'text-fg-secondary',
            )}
          >
            {k.direction === 'Up' ? (
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            ) : k.direction === 'Down' ? (
              <ArrowDownRight aria-hidden="true" className="size-3.5" />
            ) : null}
            <span className="sr-only">
              {k.direction === 'Up' ? 'up' : k.direction === 'Down' ? 'down' : 'flat'}{' '}
            </span>
            {formatNumber(Math.abs(pct), 1)}%
          </span>
          vs comparison
        </p>
      ) : null}
      {k.note ? <p className="mt-1 text-caption text-fg-muted">{k.note}</p> : null}
      {drill ? (
        <Link
          to={drill}
          className="mt-auto inline-flex items-center gap-1 pt-3 text-caption font-medium text-brand hover:underline"
          aria-label={`Details of ${k.name}`}
        >
          Details <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      ) : null}
    </div>
  );
}

/** Executive or module dashboard: server KPIs and series, with the user's saved period and layout. */
export function DashboardPage({ code: fixed }: { code?: string }) {
  const params = useParams({ strict: false }) as { code?: string };
  const code = (fixed ?? params.code ?? 'executive').toLowerCase();
  const { principal } = useSession();
  const toast = useToast();
  const known = DASHBOARDS.find((d) => d.code === code);
  const allowed = hasPermission(principal, dashboardPermission(code));
  const pref = usePreference(code, allowed && !!known);
  const [range, setRange] = useState('CurrentMonth');
  const [comparison, setComparison] = useState('PreviousPeriod');
  const [hidden, setHidden] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ range, comparison, hidden });
  // Adopt the saved preference when it arrives (state adjusted during render, not in an effect).
  const [adopted, setAdopted] = useState<unknown>(NOT_LOADED);
  if (pref.data !== undefined && pref.data !== adopted) {
    setAdopted(pref.data);
    setRange(pref.data?.preferredDateRangePreset ?? 'CurrentMonth');
    setComparison(pref.data?.preferredComparisonPreset ?? 'PreviousPeriod');
    setHidden(parseLayout(pref.data?.layoutConfigJson).hiddenKpis);
  }
  const filter = { ...presetRange(range, localToday()), comparisonPreset: comparison };
  const prefSettled = pref.data !== undefined || !!pref.error;
  const dash = useDashboard(code, filter, allowed && !!known && prefSettled);
  const save = useReportingWrite(reportingApi.savePreference, [...rptKey, 'preference', code]);
  const mine = DASHBOARDS.filter((d) => hasPermission(principal, dashboardPermission(d.code)));

  const crumbs = [{ label: 'Dashboards' }, { label: known?.label ?? code }];
  if (!known)
    return (
      <div>
        <PageHeader title="Dashboard not found" crumbs={crumbs} />
        <StatusMessage
          kind="empty"
          title="There is no such dashboard"
          description="Pick a dashboard from the menu."
        />
      </div>
    );
  if (!allowed)
    return (
      <div>
        <PageHeader title={`${known.label} dashboard`} crumbs={crumbs} />
        <StatusMessage
          kind="denied"
          title="You do not have access to this dashboard"
          description="Ask your administrator for access."
        />
      </div>
    );

  const d = dash.data;
  const kpis = (d?.kpis ?? []).filter((k) => !hidden.includes(k.kpiCode));
  return (
    <div className="space-y-5">
      <PageHeader
        title={d?.dashboardName ?? `${known.label} dashboard`}
        crumbs={crumbs}
        description={
          d
            ? `${formatDate(d.fromDate)} – ${formatDate(d.toDate)}${d.comparisonFromDate ? ` · compared with ${formatDate(d.comparisonFromDate)} – ${formatDate(d.comparisonToDate)}` : ''} · ${d.reportingCurrency}`
            : undefined
        }
        actions={
          <>
            <SelectField
              label="Period"
              value={range}
              onChange={(e) => setRange(e.target.value)}
              options={DATE_PRESETS.map((p) => ({ ...p }))}
              className="w-40"
            />
            <SelectField
              label="Compare with"
              value={comparison}
              onChange={(e) => setComparison(e.target.value)}
              options={COMPARISON_PRESETS.map((p) => ({ ...p }))}
              className="w-48"
            />
            <Button
              variant="secondary"
              className="self-end"
              icon={<Settings2 aria-hidden="true" className="size-4" />}
              onClick={() => {
                setDraft({ range, comparison, hidden });
                save.reset();
                setEditing(true);
              }}
            >
              Customise
            </Button>
          </>
        }
      />
      {mine.length > 1 ? (
        <nav aria-label="Dashboards" className="flex flex-wrap gap-2">
          {mine.map((x) => (
            <Link
              key={x.code}
              to="/dashboards/$code"
              params={{ code: x.code }}
              aria-current={x.code === code ? 'page' : undefined}
              className={clsx(
                'rounded-full border px-3 py-1 text-body-s',
                x.code === code
                  ? 'border-fg bg-fg text-surface'
                  : 'border-border text-fg-secondary hover:bg-surface-muted',
              )}
            >
              {x.label}
            </Link>
          ))}
        </nav>
      ) : null}
      {dash.error ? (
        <ReportError error={dash.error} />
      ) : !d ? (
        <StatusMessage kind="loading" title="Loading dashboard…" />
      ) : (
        <>
          {restrictedNotice(d.restrictedSections) ? (
            <p
              role="note"
              className="flex items-start gap-2 rounded-lg border border-border-subtle bg-surface-muted p-3 text-body-s text-fg-secondary"
            >
              <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {restrictedNotice(d.restrictedSections)}
            </p>
          ) : null}
          {d.reconciliationStatus &&
          d.reconciliationStatus !== 'Reconciled' &&
          d.reconciliationStatus !== 'NotApplicable' ? (
            <StatusMessage
              kind="error"
              title="Figures do not reconcile"
              description={`Difference ${formatNumber(toNumber(d.reconciliationDifference) ?? 0, 2)}. Ask finance to check before relying on these figures.`}
            />
          ) : null}
          {kpis.length ? (
            <section aria-label="Key figures">
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {kpis.map((k) => (
                  <li key={k.kpiCode}>
                    <KpiTile k={k} />
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <StatusMessage
              {...dashboardEmptyState({
                total: d.kpis.length,
                visible: kpis.length,
                restricted: d.restrictedSections,
              })!}
            />
          )}
          {d.charts.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {d.charts.map((s) => (
                <Card key={s.seriesId}>
                  <CardBody>
                    <SeriesChart series={s} />
                  </CardBody>
                </Card>
              ))}
            </div>
          ) : null}
          <p className="text-caption text-fg-muted">
            Produced {formatDateTime(d.generatedAtUtc)}
            {d.dataFreshness ? ` · ${d.dataFreshness}` : ''}
          </p>
        </>
      )}

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Customise dashboard"
        description="Saved for you only. It changes what you see, never what you are allowed to see."
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button
              busy={save.isPending}
              onClick={() =>
                save.mutate(
                  {
                    dashboardCode: code.toUpperCase(),
                    layoutConfigJson: JSON.stringify({ hiddenKpis: draft.hidden }),
                    preferredDateRangePreset: draft.range,
                    preferredComparisonPreset: draft.comparison,
                  },
                  {
                    onSuccess: () => {
                      setRange(draft.range);
                      setComparison(draft.comparison);
                      setHidden(draft.hidden);
                      setEditing(false);
                      toast({ title: 'Dashboard preferences saved' });
                    },
                  },
                )
              }
            >
              Save preferences
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-body-s text-fg-muted" data-testid="dashboard-pref-state">
            {preferenceState(pref.data)}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Default period"
              value={draft.range}
              onChange={(e) => setDraft({ ...draft, range: e.target.value })}
              options={DATE_PRESETS.map((p) => ({ ...p }))}
            />
            <SelectField
              label="Default comparison"
              value={draft.comparison}
              onChange={(e) => setDraft({ ...draft, comparison: e.target.value })}
              options={COMPARISON_PRESETS.map((p) => ({ ...p }))}
            />
          </div>
          {d?.kpis.length ? (
            <fieldset>
              <legend className="mb-2 text-body-s font-medium">Figures to show</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {d.kpis.map((k) => (
                  <label key={k.kpiCode} className="flex items-center gap-2 text-body-s">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={!draft.hidden.includes(k.kpiCode)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          hidden: e.target.checked
                            ? draft.hidden.filter((x) => x !== k.kpiCode)
                            : [...draft.hidden, k.kpiCode],
                        })
                      }
                    />
                    {k.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {save.error ? <StatusMessage kind="error" title={reportErrorText(save.error)} /> : null}
        </div>
      </Dialog>
    </div>
  );
}

/** Live home: the executive KPIs for users who may see them (small, self-contained). */
export function HomeDashboardKpis() {
  const { principal } = useSession();
  const allowed = hasPermission(principal, dashboardPermission('executive'));
  const dash = useDashboard('executive', { ...presetRange('CurrentMonth', localToday()) }, allowed);
  if (!allowed) return null;
  const kpis = (dash.data?.kpis ?? []).filter((k) => k.availabilityStatus !== 'Restricted').slice(0, 4);
  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold">This month at a glance</h2>
          <Link
            to="/dashboards/$code"
            params={{ code: 'executive' }}
            className="text-body-s font-medium text-brand hover:underline"
          >
            Open executive dashboard
          </Link>
        </div>
        {dash.error ? (
          <p className="text-body-s text-fg-muted">The key figures could not be loaded.</p>
        ) : !dash.data ? (
          <p className="text-body-s text-fg-muted">Loading key figures…</p>
        ) : kpis.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((k) => (
              <li key={k.kpiCode}>
                <KpiTile k={k} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-s text-fg-muted">
            No key figures are available for your access yet. They appear once your role includes the matching
            report permissions — ask your administrator.
          </p>
        )}
      </CardBody>
    </Card>
  );
}
