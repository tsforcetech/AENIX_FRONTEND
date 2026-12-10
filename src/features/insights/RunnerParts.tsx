import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { CalendarClock, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime, formatMoney } from '@/shared/utils/format';
import { ReportError, reportErrorText, ResultTable } from './insights-ui';
import {
  FILE_FORMATS,
  PERM,
  reportingApi,
  rptKey,
  useReportingWrite,
  useScheduleRuns,
  useSchedules,
  type ReportCatalogueItem,
  type ReportFilter,
  type SavedReportFilter,
  type ScheduledReport,
} from './reporting-api';
import {
  describeSchedule,
  fromPayload,
  PERIOD_MODES,
  scheduleExpression,
  toNumber,
  toPayload,
  toRequest,
  WEEKDAYS,
  type FilterSpec,
  type FilterValues,
  type ScheduleType,
} from './report-logic';

// ---------- saved filters ----------
export function SavedFiltersBar({
  reportCode,
  fields,
  values,
  saved,
  onApply,
}: {
  reportCode: string;
  fields: FilterSpec[];
  values: FilterValues;
  saved: UseQueryResult<SavedReportFilter[]>;
  onApply: (v: FilterValues) => void;
}) {
  const toast = useToast();
  const [chosen, setChosen] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<SavedReportFilter>();
  const [name, setName] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const key = [...rptKey, 'saved-filters', reportCode];
  const save = useReportingWrite(reportingApi.saveFilter, key);
  const del = useReportingWrite(reportingApi.deleteFilter, key);
  const list = saved.data ?? [];
  const current = list.find((f) => f.id === chosen);

  return (
    <div className="flex flex-wrap items-end gap-2 border-b border-border-subtle pb-4">
      {saved.error ? (
        <p className="text-caption text-fg-muted">Saved filters could not be loaded.</p>
      ) : (
        <SelectField
          label="Saved filters"
          className="min-w-56"
          placeholder={list.length ? 'Choose a saved filter…' : 'None saved yet'}
          disabled={!list.length}
          options={list.map((f) => ({
            value: f.id,
            label: `${f.isFavorite ? '★ ' : ''}${f.filterName}${f.isDefault ? ' (default)' : ''}`,
          }))}
          value={chosen}
          onChange={(e) => {
            setChosen(e.target.value);
            const f = list.find((x) => x.id === e.target.value);
            if (f) {
              onApply(fromPayload(f.filterPayloadJson, fields));
              toast({ title: `Applied “${f.filterName}”` });
            }
          }}
        />
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        icon={<Star aria-hidden="true" className="size-4" />}
        onClick={() => {
          setName(current?.filterName ?? '');
          setIsDefault(current?.isDefault ?? false);
          setIsFavorite(current?.isFavorite ?? false);
          save.reset();
          setSaving(true);
        }}
      >
        Save filters
      </Button>
      {current ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          icon={<Trash2 aria-hidden="true" className="size-4" />}
          onClick={() => {
            del.reset();
            setDeleting(current);
          }}
        >
          Delete saved filter
        </Button>
      ) : null}

      <Dialog
        open={saving}
        onClose={() => setSaving(false)}
        title="Save filters"
        description="Only you can see your saved filters. Saving under an existing name replaces it."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSaving(false)}>
              Cancel
            </Button>
            <Button
              busy={save.isPending}
              disabled={!name.trim()}
              onClick={() =>
                save.mutate(
                  {
                    reportCode,
                    filterName: name.trim(),
                    filterPayloadJson: toPayload(values),
                    isDefault,
                    isFavorite,
                  },
                  {
                    onSuccess: (f) => {
                      setSaving(false);
                      setChosen(f?.id ?? '');
                      toast({ title: `Filters saved as “${name.trim()}”` });
                    },
                  },
                )
              }
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField
            label="Name"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Use these filters when I open this report
          </label>
          <label className="flex items-center gap-2 text-body-s">
            <input
              type="checkbox"
              className="size-4"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
            />
            Show at the top of the list
          </label>
          {save.error ? <StatusMessage kind="error" title={reportErrorText(save.error)} /> : null}
        </div>
      </Dialog>

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(undefined)}
        title="Delete saved filter?"
        description={
          deleting
            ? `“${deleting.filterName}” will be removed. The report itself is not affected.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(undefined)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              busy={del.isPending}
              onClick={() =>
                deleting &&
                del.mutate(deleting.id, {
                  onSuccess: () => {
                    toast({ title: `“${deleting.filterName}” deleted` });
                    setDeleting(undefined);
                    setChosen('');
                  },
                })
              }
            >
              Delete
            </Button>
          </>
        }
      >
        {del.error ? <StatusMessage kind="error" title={reportErrorText(del.error)} /> : <span />}
      </Dialog>
    </div>
  );
}

// ---------- drill-down ----------
export function DrillDownDialog({
  reportCode,
  drill,
  onClose,
}: {
  reportCode: string;
  drill: { filter: ReportFilter; title: string } | undefined;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: [...rptKey, 'drilldown', reportCode, drill?.filter, page],
    enabled: !!drill,
    retry: false,
    queryFn: ({ signal }) =>
      reportingApi.drilldown(reportCode, { ...drill!.filter, page, pageSize: 50 }, signal),
  });
  const d = q.data;
  const status = d?.reconciliationStatus;
  return (
    <Dialog
      open={!!drill}
      onClose={() => {
        setPage(1);
        onClose();
      }}
      title={drill?.title ?? ''}
      description="The records behind the figure, checked against the server's total for the same filters."
      size="xl"
    >
      {q.error ? (
        <ReportError error={q.error} />
      ) : !d ? (
        <StatusMessage kind="loading" title="Loading records…" />
      ) : (
        <div className="space-y-4">
          <dl className="grid gap-3 text-body-s sm:grid-cols-3">
            <div>
              <dt className="text-fg-muted">Expected total</dt>
              <dd className="font-semibold tabular-nums">
                {toNumber(d.expectedTotal) == null ? '—' : formatMoney(toNumber(d.expectedTotal), 'AED')}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted">Total of these records</dt>
              <dd className="font-semibold tabular-nums">
                {toNumber(d.actualDrillDownTotal) == null
                  ? '—'
                  : formatMoney(toNumber(d.actualDrillDownTotal), 'AED')}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted">Check</dt>
              <dd>
                {status === 'Reconciled' ? (
                  <StatusBadge status="Reconciled" />
                ) : status === 'VarianceDetected' ? (
                  <span className="font-semibold text-danger">
                    Difference of {formatMoney(toNumber(d.reconciliationDifference), 'AED')}
                  </span>
                ) : (
                  'Not applicable'
                )}
              </dd>
            </div>
          </dl>
          <div className="rounded-lg border border-border-subtle">
            <ResultTable
              caption="Contributing records"
              columns={d.columns}
              rows={d.records}
              loading={q.isFetching}
            />
          </div>
          {d.totalCount > d.pageSize ? (
            <div className="flex items-center justify-between text-caption text-fg-muted">
              <span>
                Page {d.page} of {Math.ceil(d.totalCount / d.pageSize)} · {d.totalCount} records
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page * d.pageSize >= d.totalCount}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </span>
            </div>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

// ---------- schedules ----------
export function RunsDialog({ schedule, onClose }: { schedule?: ScheduledReport; onClose: () => void }) {
  const runs = useScheduleRuns(schedule?.id);
  return (
    <Dialog open={!!schedule} onClose={onClose} title={schedule ? `Runs — ${schedule.name}` : ''} size="lg">
      <DataTable
        caption="Schedule runs"
        rows={runs.data}
        loading={runs.isPending}
        error={runs.error}
        onRetry={() => void runs.refetch()}
        rowKey={(r) => r.id}
        emptyTitle="No runs yet"
        emptyDescription="Runs appear here after the first scheduled time."
        columns={[
          { key: 'at', header: 'Ran', cell: (r) => formatDateTime(r.executedAtUtc) },
          {
            key: 'period',
            header: 'Period',
            cell: (r) => `${formatDate(r.periodFrom)} – ${formatDate(r.periodTo)}`,
          },
          { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          { key: 'rows', header: 'Rows', align: 'right', cell: (r) => r.rowCount },
          { key: 'note', header: 'Note', cell: (r) => r.failureReason ?? r.fileName ?? '—' },
        ]}
      />
    </Dialog>
  );
}

export function SchedulesTable({
  schedules,
  loading,
  error,
  onRetry,
  onRuns,
  reportName,
}: {
  schedules: ScheduledReport[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onRuns: (s: ScheduledReport) => void;
  reportName?: (code: string) => string;
}) {
  return (
    <DataTable
      caption="Scheduled reports"
      rows={schedules}
      loading={loading}
      error={error}
      onRetry={onRetry}
      rowKey={(s) => s.id}
      emptyTitle="No schedules yet"
      emptyDescription="Open a report, set its filters and choose Schedule this report."
      columns={[
        { key: 'name', header: 'Name', cell: (s) => <span className="font-medium">{s.name}</span> },
        ...(reportName
          ? [{ key: 'report', header: 'Report', cell: (s: ScheduledReport) => reportName(s.reportCode) }]
          : []),
        { key: 'when', header: 'When', cell: (s) => describeSchedule(s.scheduleType, s.scheduleExpression) },
        { key: 'fmt', header: 'Format', cell: (s) => s.outputFormat },
        { key: 'next', header: 'Next run', cell: (s) => formatDateTime(s.nextExecutionUtc) },
        { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
        {
          key: 'runs',
          header: <span className="sr-only">Actions</span>,
          align: 'right',
          cell: (s) => (
            <Button size="sm" variant="ghost" onClick={() => onRuns(s)} aria-label={`View runs of ${s.name}`}>
              View runs
            </Button>
          ),
        },
      ]}
    />
  );
}

function ScheduleDialog({
  open,
  onClose,
  report,
  filter,
}: {
  open: boolean;
  onClose: () => void;
  report: ReportCatalogueItem;
  filter: ReportFilter;
}) {
  const toast = useToast();
  const formats = report.supportedFormats.filter((f) =>
    (FILE_FORMATS as readonly string[]).includes(f.toUpperCase()),
  );
  const [name, setName] = useState(report.displayName);
  const [type, setType] = useState<ScheduleType>('Monthly');
  const [time, setTime] = useState('07:00');
  const [weekday, setWeekday] = useState('Monday');
  const [monthDay, setMonthDay] = useState('1');
  const [onceAt, setOnceAt] = useState('');
  const [periodMode, setPeriodMode] = useState('PreviousMonth');
  const [format, setFormat] = useState(formats[0] ?? 'XLSX');
  const [err, setErr] = useState<string>();
  const create = useReportingWrite(reportingApi.createSchedule, [...rptKey, 'schedules']);
  const expr = scheduleExpression({ type, time, weekday, monthDay, onceAt });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Schedule this report"
      description="The report runs on its own with the filters you have set; the dates follow the period you choose. Times are Dubai time."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            busy={create.isPending}
            onClick={() => {
              if (!name.trim()) return setErr('Give the schedule a name.');
              if (!expr) return setErr('Complete the timing: choose a valid time, day or date.');
              setErr(undefined);
              create.mutate(
                {
                  reportCode: report.reportCode,
                  name: name.trim(),
                  filters: filter,
                  periodMode,
                  outputFormat: format,
                  scheduleType: type,
                  scheduleExpression: expr,
                  timeZoneId: 'Asia/Dubai',
                  audienceType: 'Internal',
                },
                {
                  onSuccess: () => {
                    toast({ title: 'Schedule created' });
                    onClose();
                  },
                },
              );
            }}
          >
            Create schedule
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          required
          className="sm:col-span-2"
          maxLength={150}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <SelectField
          label="How often"
          value={type}
          onChange={(e) => setType(e.target.value as ScheduleType)}
          options={[
            { value: 'Daily', label: 'Every day' },
            { value: 'Weekly', label: 'Every week' },
            { value: 'Monthly', label: 'Every month' },
            { value: 'OneTime', label: 'Once' },
          ]}
        />
        {type === 'OneTime' ? (
          <TextField
            label="Date and time"
            type="datetime-local"
            value={onceAt}
            onChange={(e) => setOnceAt(e.target.value)}
          />
        ) : (
          <TextField label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        )}
        {type === 'Weekly' ? (
          <SelectField
            label="Day of the week"
            value={weekday}
            onChange={(e) => setWeekday(e.target.value)}
            options={WEEKDAYS.map((d) => ({ value: d, label: d }))}
          />
        ) : null}
        {type === 'Monthly' ? (
          <SelectField
            label="Day of the month"
            value={monthDay}
            onChange={(e) => setMonthDay(e.target.value)}
            options={[
              ...Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
              { value: 'END', label: 'Last day of the month' },
            ]}
          />
        ) : null}
        <SelectField
          label="Report period"
          value={periodMode}
          onChange={(e) => setPeriodMode(e.target.value)}
          options={PERIOD_MODES.map((p) => ({ ...p }))}
        />
        <SelectField
          label="File format"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          options={formats.map((f) => ({ value: f, label: f }))}
        />
        {err ? (
          <p role="alert" className="text-body-s font-medium text-danger sm:col-span-2">
            {err}
          </p>
        ) : null}
        {create.error ? (
          <div className="sm:col-span-2">
            <StatusMessage kind="error" title={reportErrorText(create.error)} />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

/** Schedules of this report (view permission) and "Schedule this report" (manage permission). */
export function ScheduleSection({
  report,
  values,
  fields,
}: {
  report: ReportCatalogueItem;
  values: FilterValues;
  fields: FilterSpec[];
}) {
  const { principal } = useSession();
  const canView = hasPermission(principal, PERM.schedulesView);
  const canManage = hasPermission(principal, PERM.schedulesManage);
  const list = useSchedules(canView);
  const [creating, setCreating] = useState(false);
  const [runsOf, setRunsOf] = useState<ScheduledReport>();
  if (!canView && !canManage) return null;
  const mine = list.data?.filter((s) => s.reportCode.toUpperCase() === report.reportCode.toUpperCase());
  // Dates come from the schedule's period; paging does not apply to a scheduled file.
  const filter = Object.fromEntries(
    Object.entries(toRequest(values, fields)).filter(
      ([k]) => !['fromDate', 'toDate', 'page', 'pageSize'].includes(k),
    ),
  ) as ReportFilter;
  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-s font-semibold">Schedules</h2>
          {canManage ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<CalendarClock aria-hidden="true" className="size-4" />}
              onClick={() => setCreating(true)}
            >
              Schedule this report
            </Button>
          ) : null}
        </div>
        {canView ? (
          <div className="rounded-lg border border-border-subtle">
            <SchedulesTable
              schedules={mine}
              loading={list.isPending}
              error={list.error}
              onRetry={() => void list.refetch()}
              onRuns={setRunsOf}
            />
          </div>
        ) : (
          <p className="text-body-s text-fg-muted">You can create schedules but not view the list.</p>
        )}
      </CardBody>
      {creating ? (
        <ScheduleDialog open onClose={() => setCreating(false)} report={report} filter={filter} />
      ) : null}
      <RunsDialog schedule={runsOf} onClose={() => setRunsOf(undefined)} />
    </Card>
  );
}
