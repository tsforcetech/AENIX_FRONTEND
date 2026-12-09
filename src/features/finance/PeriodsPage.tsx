import { CalendarPlus, ClipboardCheck, Lock, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { formatDate } from '@/shared/utils/format';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ActionDialog, Loadable, Section, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  FIN,
  PERIOD_MOVES,
  aed,
  finPath,
  finTone,
  monthEnd,
  nextDay,
  useFinCan,
  useFinGet,
  useFinWrite,
  words,
  type ClosingPreview,
  type ClosingReadiness,
  type FinancialPeriod,
  type FinancialYear,
} from './finance-api';

const YEARS = `${FIN}/financial-years`;
const PERIODS = `${FIN}/financial-periods`;
const CLOSED = new Set(['SoftClosed', 'HardClosed']);

const badge = (s: unknown) => <Badge tone={finTone(s)}>{words(s)}</Badge>;

/**
 * Financial years & periods (FE:36-85, GLE:18-46, AFE:473-484). Years: list, add, edit, close (finance.period.close).
 * Periods: list per year, add, change status (close / reopen), closing check (preview + readiness).
 */
export function PeriodsPage() {
  const can = useFinCan();
  const write = useFinWrite();
  const [yearId, setYearId] = useState('');
  const [action, setAction] = useState<ActionSpec>();
  const [check, setCheck] = useState<FinancialPeriod>();
  const allowed = can('finance.invoice.view');
  const manage = can('finance.period.manage');
  const years = useFinGet<FinancialYear[]>(YEARS, allowed);
  const year = years.data?.find((y) => y.id === yearId) ?? years.data?.[0];
  const periods = useFinGet<FinancialPeriod[]>(
    `${PERIODS}?financialYearId=${encodeURIComponent(year?.id ?? '')}`,
    allowed && !!year,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Financial years & periods" />
        <StatusMessage kind="denied" title="You do not have permission to view financial periods" />
      </div>
    );

  const yearForm = (y?: FinancialYear): ActionSpec =>
    y
      ? {
          title: `Edit ${y.yearCode}`,
          description: 'The year code cannot change. Dates are locked once journals are posted in the year.',
          schema: 'UpdateFinancialYearRequest',
          exclude: ['concurrencyStamp'],
          extra: { concurrencyStamp: y.concurrencyStamp },
          initial: { name: y.name, startDate: y.startDate, endDate: y.endDate },
          method: 'put',
          path: finPath('financial-years', y.id),
          submitLabel: 'Save',
          done: 'Financial year saved',
          check: (b) =>
            String(b.endDate) < String(b.startDate) ? 'The end date is before the start date.' : undefined,
        }
      : (() => {
          const last = years.data?.[0];
          const start = last ? nextDay(last.endDate) : `${new Date().getUTCFullYear()}-01-01`;
          const end = `${String(Number(start.slice(0, 4)) + 1)}${start.slice(4)}`;
          return {
            title: 'New financial year',
            description: 'Years cannot overlap. Add the months (periods) after the year is created.',
            schema: 'CreateFinancialYearRequest',
            initial: {
              yearCode: `FY${start.slice(0, 4)}`,
              name: `Financial year ${start.slice(0, 4)}`,
              startDate: start,
              endDate: new Date(Date.parse(`${end}T00:00:00Z`) - 86400000).toISOString().slice(0, 10),
            },
            path: YEARS,
            submitLabel: 'Create year',
            done: 'Financial year created',
            check: (b) =>
              String(b.endDate) < String(b.startDate) ? 'The end date is before the start date.' : undefined,
            onDone: (r) => {
              if (r?.id) setYearId(String(r.id));
            },
          };
        })();

  const closeYear = (y: FinancialYear): ActionSpec => ({
    title: `Close ${y.yearCode}`,
    description:
      'Hard-closes the year. Every period in it must already be soft- or hard-closed. This cannot be undone from this screen.',
    schema: 'CloseFinancialYearRequest',
    exclude: ['concurrencyStamp'],
    extra: { concurrencyStamp: y.concurrencyStamp },
    required: ['reason'],
    path: finPath('financial-years', y.id, '/close'),
    submitLabel: 'Close year',
    done: 'Financial year closed',
  });

  const periodForm = (y: FinancialYear): ActionSpec => {
    const list = periods.data ?? [];
    const lastEnd = list.reduce((m, p) => (p.endDate > m ? p.endDate : m), '');
    const start = lastEnd ? nextDay(lastEnd) : y.startDate;
    const end = monthEnd(start) > y.endDate ? y.endDate : monthEnd(start);
    const n = list.reduce((m, p) => Math.max(m, Number(p.periodNumber) || 0), 0) + 1;
    return {
      title: `New period in ${y.yearCode}`,
      description:
        'A period is usually one month. Its dates must fall inside the year and not overlap another period.',
      schema: 'CreateFinancialPeriodRequest',
      exclude: ['financialYearId'],
      extra: { financialYearId: y.id },
      initial: {
        periodNumber: String(n),
        periodCode: `${y.yearCode}-${String(n).padStart(2, '0')}`,
        name: new Date(`${start}T00:00:00Z`).toLocaleString('en-GB', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }),
        startDate: start,
        endDate: end,
      },
      path: PERIODS,
      submitLabel: 'Create period',
      done: 'Period created',
      check: (b) =>
        String(b.endDate) < String(b.startDate)
          ? 'The end date is before the start date.'
          : String(b.startDate) < y.startDate || String(b.endDate) > y.endDate
            ? `The period must fall within ${y.startDate} to ${y.endDate}.`
            : undefined,
    };
  };

  const statusForm = (p: FinancialPeriod): ActionSpec => {
    const moves =
      PERIOD_MOVES[p.status]?.filter((s) => s !== 'Reopened' || can('finance.period.reopen')) ?? [];
    return {
      title: `Change status of ${p.periodCode}`,
      description:
        'Soft close stops new postings but can be reopened (with a reason). Hard close is final. Closing is refused while unposted documents remain in the period. Leave the ledger controls empty to follow the status.',
      schema: 'UpdateFinancialPeriodStatusRequest',
      exclude: ['concurrencyStamp'],
      extra: { concurrencyStamp: p.concurrencyStamp },
      initial: { status: moves[0] ?? '' },
      choices: {
        status: moves,
        apControlStatus: ['Open', 'Closed'],
        arControlStatus: ['Open', 'Closed'],
        glControlStatus: ['Open', 'Closed'],
      },
      path: finPath('financial-periods', p.id, '/status'),
      submitLabel: 'Change status',
      done: 'Period status changed',
      check: (b) =>
        !moves.includes(String(b.status))
          ? 'Choose one of the offered statuses.'
          : b.status === 'Reopened' && !String(b.reason ?? '').trim()
            ? 'Give the reason for reopening.'
            : undefined,
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial years & periods"
        crumbs={[{ label: 'Finance workbench', to: '/finance' }]}
        description="Accounting years and their months. Choose a year to see its periods. Postings are only accepted in an open period."
        actions={
          can('finance.period.manage') ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setAction(yearForm())}>
              New financial year
            </Button>
          ) : null
        }
      />
      <Section title="Financial years">
        <DataTable
          caption="Financial years"
          rows={years.data}
          loading={years.isPending}
          error={years.error}
          rowKey={(y) => y.id}
          emptyTitle="No financial years yet"
          emptyDescription={manage ? 'Create the first financial year to start.' : undefined}
          columns={[
            {
              key: 'code',
              header: 'Year',
              cell: (y) => (
                <button
                  type="button"
                  aria-pressed={y.id === year?.id}
                  onClick={() => setYearId(y.id)}
                  className={
                    y.id === year?.id ? 'font-semibold text-brand underline' : 'font-medium hover:underline'
                  }
                >
                  {y.yearCode}
                </button>
              ),
            },
            { key: 'name', header: 'Name', cell: (y) => y.name },
            { key: 'from', header: 'From', cell: (y) => y.startDate },
            { key: 'to', header: 'To', cell: (y) => y.endDate },
            { key: 'status', header: 'Status', cell: (y) => badge(y.status) },
            { key: 'closed', header: 'Closed', cell: (y) => dt(y.closedAtUtc), hideOnMobile: true },
            {
              key: 'act',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (y) =>
                y.status === 'HardClosed' ? null : (
                  <div className="flex justify-end gap-1">
                    {manage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Pencil className="size-4" />}
                        onClick={() => setAction(yearForm(y))}
                      >
                        Edit
                      </Button>
                    ) : null}
                    {can('finance.period.close') ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Lock className="size-4" />}
                        onClick={() => setAction(closeYear(y))}
                      >
                        Close year
                      </Button>
                    ) : null}
                  </div>
                ),
            },
          ]}
        />
      </Section>
      {year ? (
        <Section
          title={`Periods in ${year.yearCode}`}
          action={
            manage && year.status !== 'HardClosed' ? (
              <Button
                variant="secondary"
                icon={<CalendarPlus className="size-4" />}
                onClick={() => setAction(periodForm(year))}
              >
                New period
              </Button>
            ) : null
          }
        >
          <DataTable
            caption={`Periods in ${year.yearCode}`}
            rows={
              periods.data
                ? [...periods.data].sort((a, b) => a.startDate.localeCompare(b.startDate))
                : undefined
            }
            loading={periods.isPending}
            error={periods.error}
            rowKey={(p) => p.id}
            emptyTitle="No periods in this year yet"
            emptyDescription={manage ? 'Add the months of the year with “New period”.' : undefined}
            columns={[
              { key: 'no', header: 'No.', cell: (p) => p.periodNumber },
              {
                key: 'code',
                header: 'Period',
                cell: (p) => <span className="font-medium">{p.periodCode}</span>,
              },
              { key: 'name', header: 'Name', cell: (p) => p.name, hideOnMobile: true },
              {
                key: 'dates',
                header: 'Dates',
                cell: (p) => `${formatDate(p.startDate)} – ${formatDate(p.endDate)}`,
              },
              { key: 'status', header: 'Status', cell: (p) => badge(p.status) },
              {
                key: 'ctl',
                header: 'Ledger controls (AP / AR / GL)',
                hideOnMobile: true,
                cell: (p) => `${d(p.apControlStatus)} / ${d(p.arControlStatus)} / ${d(p.glControlStatus)}`,
              },
              {
                key: 'act',
                header: <span className="sr-only">Actions</span>,
                align: 'right',
                cell: (p) => (
                  <div className="flex justify-end gap-1">
                    {manage ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<ClipboardCheck className="size-4" />}
                        onClick={() => setCheck(p)}
                      >
                        Closing check
                      </Button>
                    ) : null}
                    {manage && PERIOD_MOVES[p.status]?.length ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<RefreshCw className="size-4" />}
                        onClick={() => setAction(statusForm(p))}
                      >
                        Change status
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
          {periods.data?.length && periods.data.some((p) => !CLOSED.has(p.status)) ? (
            <p className="text-caption text-fg-muted">
              The year can be closed only when every period is soft- or hard-closed.
            </p>
          ) : null}
        </Section>
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <ClosingCheck period={check} onClose={() => setCheck(undefined)} />
    </div>
  );
}

/** GET closing-preview (GLE:38-46) and readiness (AFE:473-484), side by side. Advisory: the server checks again on close. */
function ClosingCheck({ period, onClose }: { period?: FinancialPeriod; onClose: () => void }) {
  const preview = useFinGet<ClosingPreview>(
    period ? finPath('financial-periods', period.id, '/closing-preview') : '',
    !!period,
  );
  const ready = useFinGet<ClosingReadiness>(
    period ? finPath('financial-periods', period.id, '/readiness') : '',
    !!period,
  );
  return (
    <Dialog
      open={!!period}
      onClose={onClose}
      title={`Closing check — ${period?.periodCode ?? ''}`}
      description="What would stop or warn on closing this period. The server checks again when you close."
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {period ? (
        <div className="space-y-5">
          <Loadable q={preview}>
            {(p) => (
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Closing preview</h3>
                  <Badge tone={p.canClose ? 'success' : 'danger'}>
                    {p.canClose ? 'Can close' : 'Blocked'}
                  </Badge>
                </div>
                <p className="text-body-s text-fg-muted">
                  Debits {aed(p.periodDebitAed)} AED · Credits {aed(p.periodCreditAed)} AED · Trial balance{' '}
                  {p.isTrialBalanceBalanced ? 'balanced' : 'not balanced'} · Control accounts{' '}
                  {p.isControlReconciled ? 'reconciled' : 'not reconciled'}
                </p>
                <Findings rows={p.exceptions.map((e) => ({ ...e, area: e.category }))} />
              </Card>
            )}
          </Loadable>
          <Loadable q={ready}>
            {(r) => (
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Closing readiness</h3>
                  <Badge tone={r.canClose ? 'success' : 'danger'}>
                    {r.blockerCount} blockers · {r.warningCount} warnings
                  </Badge>
                </div>
                <Findings rows={r.findings} />
              </Card>
            )}
          </Loadable>
        </div>
      ) : null}
    </Dialog>
  );
}

function Findings({
  rows,
}: {
  rows: { code: string; severity: string; area: string; message: string; count: number }[];
}) {
  if (!rows.length) return <p className="text-body-s text-fg-muted">Nothing found.</p>;
  return (
    <ul className="divide-y divide-border-subtle">
      {rows.map((f) => (
        <li key={f.code} className="flex flex-wrap items-start justify-between gap-2 py-2">
          <div className="min-w-0">
            <p className="text-body-s font-medium">{f.message}</p>
            <p className="text-caption text-fg-muted">
              {words(f.area)} · {f.code} · {f.count}
            </p>
          </div>
          <Badge tone={finTone(f.severity)}>{words(f.severity)}</Badge>
        </li>
      ))}
    </ul>
  );
}
