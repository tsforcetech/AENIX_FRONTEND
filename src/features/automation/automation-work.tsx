import { History, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField } from '@/shared/ui/Field';
import { formatDateTime } from '@/shared/utils/format';
import { ActionDialog, useOpsWrite, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { ConfirmDialog, type ConfirmSpec } from '@/features/finance/accounts-d-ui';
import {
  AUTO,
  AUTO_KEY,
  CANCELLABLE,
  EXECUTION_STATUSES,
  PERM,
  RETRYABLE,
  formatDuration,
  handlerLabel,
  isFinanceHandler,
  useAutoGet,
  type DeadLetterRecord,
  type JobDefinition,
  type JobExecutionAttempt,
  type JobSchedule,
  type JobWorkItem,
  type ScheduledJobMisfire,
} from './automation-api';

const PAGE_SIZE = 50;
const FINANCE_NOTE = 'Billing work is re-run from the billing workbench';
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

function useCan() {
  const { principal } = useSession();
  return (p: string) => hasPermission(principal, p);
}

function Pager({ page, more, onPage }: { page: number; more: boolean; onPage: (p: number) => void }) {
  if (page <= 1 && !more) return null;
  return (
    <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
      <span>Page {page}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={!more} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export function ExecutionsTab({
  jobFilter,
  onJobFilter,
}: {
  jobFilter: string;
  onJobFilter: (c: string) => void;
}) {
  const can = useCan();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const runs = useAutoGet<JobWorkItem[]>(
    `${AUTO}/executions`,
    true,
    { status: status || undefined, jobCode: jobFilter || undefined, page, pageSize: PAGE_SIZE },
    30_000,
  );
  const jobs = useAutoGet<JobDefinition[]>(`${AUTO}/jobs`, can(PERM.jobsView));
  const write = useOpsWrite(AUTO_KEY);
  const [confirm, setConfirm] = useState<ConfirmSpec>();
  const [attemptsOf, setAttemptsOf] = useState<JobWorkItem>();
  const codes = [...new Set([...(jobs.data ?? []).map((j) => j.jobCode), ...(jobFilter ? [jobFilter] : [])])];
  const rows = runs.data ?? [];
  return (
    <Card>
      <div className="flex flex-wrap gap-3 px-5 pt-5">
        <SelectField
          label="Status"
          className="w-52"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          placeholder="All statuses"
          options={EXECUTION_STATUSES.map((s) => ({ value: s, label: words(s) }))}
        />
        <SelectField
          label="Job"
          className="w-64"
          value={jobFilter}
          onChange={(e) => {
            onJobFilter(e.target.value);
            setPage(1);
          }}
          placeholder="All jobs"
          options={codes.map((c) => ({
            value: c,
            label: jobs.data?.find((j) => j.jobCode === c)?.jobName ?? c,
          }))}
        />
      </div>
      <div className="mt-4">
        <DataTable
          caption="Job runs"
          rows={runs.data}
          loading={runs.isPending}
          error={runs.error}
          onRetry={() => void runs.refetch()}
          rowKey={(r) => r.id}
          emptyTitle="No runs match"
          emptyDescription="Runs appear here when a schedule fires or someone starts a job."
          columns={[
            {
              key: 'j',
              header: 'Job',
              cell: (r) => (
                <span>
                  <span className="font-medium">{r.jobCode}</span>
                  <span className="block text-caption text-fg-muted">
                    {handlerLabel(r.handlerKey)} ·{' '}
                    {r.executionIdentityType === 'UserInitiated' ? 'started by a person' : 'automatic'}
                  </span>
                </span>
              ),
            },
            { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            {
              key: 't',
              header: 'Started',
              cell: (r) => formatDateTime(r.startedAtUtc ?? r.availableAtUtc),
            },
            {
              key: 'a',
              header: 'Attempts',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => (
                <span className="tabular-nums">
                  {r.attemptCount} / {r.maxAttempts}
                </span>
              ),
            },
            {
              key: 'r',
              header: 'Result',
              hideOnMobile: true,
              cell: (r) =>
                r.lastError ? (
                  <span className="block max-w-72 truncate text-caption text-danger" title={r.lastError}>
                    {r.failureCategory ? `${words(r.failureCategory)}: ` : ''}
                    {r.lastError}
                  </span>
                ) : (
                  <span className="block max-w-72 truncate text-caption text-fg-muted">
                    {r.resultSummary ?? '—'}
                  </span>
                ),
            },
            {
              key: 'x',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (r) => {
                const finance = isFinanceHandler(r.handlerKey);
                return (
                  <span className="flex flex-wrap justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<History aria-hidden="true" />}
                      aria-label={`Attempts of ${r.jobCode} run`}
                      onClick={() => setAttemptsOf(r)}
                    >
                      Attempts
                    </Button>
                    {RETRYABLE.includes(r.status) && can(PERM.executionsRetry) ? (
                      finance ? (
                        <span className="text-caption text-fg-muted">{FINANCE_NOTE}</span>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<RotateCcw aria-hidden="true" />}
                          aria-label={`Retry ${r.jobCode} run`}
                          onClick={() =>
                            setConfirm({
                              title: `Retry this ${r.jobCode} run?`,
                              description: 'The run is queued again and a worker picks it up shortly.',
                              confirm: 'Retry run',
                              path: `${AUTO}/executions/${encodeURIComponent(r.id)}/retry`,
                              body: () => undefined,
                              done: 'Run queued again',
                            })
                          }
                        >
                          Retry
                        </Button>
                      )
                    ) : null}
                    {CANCELLABLE.includes(r.status) && can(PERM.executionsCancel) ? (
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<XCircle aria-hidden="true" />}
                        aria-label={`Cancel ${r.jobCode} run`}
                        onClick={() =>
                          setConfirm({
                            title: `Cancel this ${r.jobCode} run?`,
                            description:
                              r.status === 'Running' || r.status === 'Claimed'
                                ? 'The worker is asked to stop; work already done is not undone.'
                                : 'The run will not start. This cannot be undone.',
                            confirm: 'Cancel run',
                            danger: true,
                            path: `${AUTO}/executions/${encodeURIComponent(r.id)}/cancel`,
                            body: () => undefined,
                            done: 'Run cancelled',
                          })
                        }
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </span>
                );
              },
            },
          ]}
          footer={<Pager page={page} more={rows.length === PAGE_SIZE} onPage={setPage} />}
        />
      </div>
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(undefined)} write={write} />
      <AttemptsDialog run={attemptsOf} onClose={() => setAttemptsOf(undefined)} />
    </Card>
  );
}

function AttemptsDialog({ run, onClose }: { run?: JobWorkItem; onClose: () => void }) {
  const attempts = useAutoGet<JobExecutionAttempt[]>(
    `${AUTO}/executions/${encodeURIComponent(run?.id ?? '')}/attempts`,
    !!run,
  );
  return (
    <Dialog open={!!run} onClose={onClose} title={`Attempts — ${run?.jobCode ?? ''}`} size="xl">
      {run ? (
        <DataTable
          caption="Attempts"
          rows={attempts.data}
          loading={attempts.isPending}
          error={attempts.error}
          rowKey={(a) => a.id}
          emptyTitle="No attempts yet"
          emptyDescription="The run has not been picked up by a worker."
          columns={[
            { key: 'n', header: '#', cell: (a) => <span className="tabular-nums">{a.attemptNumber}</span> },
            { key: 's', header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
            { key: 'w', header: 'Worker', cell: (a) => a.workerCode },
            { key: 't', header: 'Started', cell: (a) => formatDateTime(a.startedAtUtc) },
            { key: 'd', header: 'Took', align: 'right', cell: (a) => formatDuration(a.durationMs) },
            {
              key: 'e',
              header: 'Problem',
              cell: (a) =>
                a.errorMessage ? (
                  <span className="text-caption text-danger">
                    {a.failureCategory ? `${words(a.failureCategory)}: ` : ''}
                    {a.errorMessage}
                  </span>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      ) : null}
    </Dialog>
  );
}

const MISFIRE_STATUS: Record<string, string> = {
  PendingIntervention: 'Needs a decision',
  RunOnceApproved: 'Run once',
  SkippedByOperator: 'Skipped',
};

export function MisfiresTab() {
  const can = useCan();
  const [status, setStatus] = useState('PendingIntervention');
  const misfires = useAutoGet<ScheduledJobMisfire[]>(`${AUTO}/misfires`, true, {
    status: status || undefined,
  });
  const schedules = useAutoGet<JobSchedule[]>(`${AUTO}/schedules`);
  const jobs = useAutoGet<JobDefinition[]>(`${AUTO}/jobs`, can(PERM.jobsView));
  const write = useOpsWrite(AUTO_KEY);
  const [action, setAction] = useState<ActionSpec>();
  const sched = new Map((schedules.data ?? []).map((s) => [s.id, s]));
  const jobOf = (scheduleId: string) => {
    const s = sched.get(scheduleId);
    return s ? jobs.data?.find((j) => j.id === s.jobDefinitionId) : undefined;
  };
  const resolve = (m: ScheduledJobMisfire): ActionSpec => {
    // Unknown job (no job permission) is treated like billing: skip only (deny by default).
    const skipOnly = isFinanceHandler(jobOf(m.scheduleId)?.handlerKey);
    return {
      title: 'Decide about this missed run',
      description: `“${sched.get(m.scheduleId)?.scheduleName ?? 'A schedule'}” should have run at ${formatDateTime(m.occurrenceUtc)}.${skipOnly ? ' Billing runs can only be skipped here.' : ''}`,
      schema: 'ResolveMisfireRequest',
      include: ['action', 'resolutionNotes'],
      options: {
        action: [
          ...(skipOnly ? [] : [{ value: 'RunOnce', label: 'Run it now, once' }]),
          { value: 'Skip', label: 'Skip it' },
        ],
      },
      initial: skipOnly ? { action: 'Skip' } : undefined,
      labels: { action: 'Decision', resolutionNotes: 'Notes' },
      path: `${AUTO}/misfires/${encodeURIComponent(m.id)}/resolve`,
      submitLabel: 'Confirm decision',
      done: 'Missed run resolved',
    };
  };
  return (
    <Card>
      <div className="px-5 pt-5">
        <SelectField
          label="Show"
          className="w-56"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'PendingIntervention', label: 'Needs a decision' },
            { value: '', label: 'All missed runs' },
          ]}
        />
      </div>
      <div className="mt-4">
        <DataTable
          caption="Missed runs"
          rows={misfires.data}
          loading={misfires.isPending}
          error={misfires.error}
          rowKey={(m) => m.id}
          emptyTitle={status ? 'No missed runs need a decision' : 'No missed runs'}
          emptyDescription="A run is listed here when the service was down at its time and its schedule asks an administrator."
          columns={[
            {
              key: 's',
              header: 'Schedule',
              cell: (m) => (
                <span>
                  <span className="font-medium">{sched.get(m.scheduleId)?.scheduleName ?? '—'}</span>
                  <span className="block text-caption text-fg-muted">
                    {jobOf(m.scheduleId)?.jobName ?? ''}
                  </span>
                </span>
              ),
            },
            { key: 'o', header: 'Was due', cell: (m) => formatDateTime(m.occurrenceUtc) },
            {
              key: 'st',
              header: 'Status',
              cell: (m) => <StatusBadge status={MISFIRE_STATUS[m.status] ?? words(m.status)} />,
            },
            {
              key: 'r',
              header: 'Decided',
              hideOnMobile: true,
              cell: (m) =>
                m.resolvedAtUtc
                  ? `${formatDateTime(m.resolvedAtUtc)}${m.resolutionNotes ? ` · ${m.resolutionNotes}` : ''}`
                  : '—',
            },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (m) =>
                m.status === 'PendingIntervention' && can(PERM.resolveMisfire) ? (
                  <Button size="sm" variant="secondary" onClick={() => setAction(resolve(m))}>
                    Decide
                  </Button>
                ) : null,
            },
          ]}
        />
      </div>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Card>
  );
}

const DL_STATUS: Record<string, string> = {
  RequeuedNewInvocation: 'Requeued',
  Retried: 'Retried',
  Open: 'Open',
};

export function DeadLettersTab() {
  const can = useCan();
  const [status, setStatus] = useState('Open');
  const [page, setPage] = useState(1);
  const list = useAutoGet<DeadLetterRecord[]>(`${AUTO}/dead-letters`, true, {
    status: status || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const write = useOpsWrite(AUTO_KEY);
  const [confirm, setConfirm] = useState<ConfirmSpec>();
  const rows = list.data ?? [];
  return (
    <Card>
      <div className="px-5 pt-5">
        <SelectField
          label="Show"
          className="w-56"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'Open', label: 'Still failing' },
            { value: '', label: 'All failed work' },
          ]}
        />
      </div>
      <div className="mt-4">
        <DataTable
          caption="Failed work"
          rows={list.data}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          rowKey={(d) => d.id}
          emptyTitle={status ? 'Nothing is failing' : 'No failed work'}
          emptyDescription="Work lands here after it has failed every allowed attempt."
          columns={[
            {
              key: 'j',
              header: 'Job',
              cell: (d) => (
                <span>
                  <span className="font-medium">{d.jobCode}</span>
                  <span className="block text-caption text-fg-muted">{handlerLabel(d.handlerKey)}</span>
                </span>
              ),
            },
            {
              key: 'p',
              header: 'Problem',
              cell: (d) => (
                <span className="block max-w-96 text-caption">
                  <span className="font-medium">{words(d.failureCategory)}</span>
                  <span className="block text-fg-muted">{d.diagnosticSummary}</span>
                </span>
              ),
            },
            { key: 'n', header: 'Attempts', align: 'right', hideOnMobile: true, cell: (d) => d.attemptCount },
            { key: 't', header: 'Failed', cell: (d) => formatDateTime(d.createdAtUtc), hideOnMobile: true },
            {
              key: 's',
              header: 'Status',
              cell: (d) => <StatusBadge status={DL_STATUS[d.status] ?? words(d.status)} />,
            },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (d) =>
                d.status === 'Open' && can(PERM.executionsRetry) ? (
                  isFinanceHandler(d.handlerKey) ? (
                    <span className="text-caption text-fg-muted">{FINANCE_NOTE}</span>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<RotateCcw aria-hidden="true" />}
                      aria-label={`Retry failed ${d.jobCode}`}
                      onClick={() =>
                        setConfirm({
                          title: `Retry the failed ${d.jobCode} work?`,
                          description:
                            'It is queued again with the same data. Fix the cause first, or it may fail again.',
                          confirm: 'Retry',
                          reason: 'optional',
                          reasonLabel: 'What was fixed (optional)',
                          path: `${AUTO}/dead-letters/${encodeURIComponent(d.id)}/retry`,
                          body: (notes) => ({ resolutionNotes: notes || null, updatedPayloadJson: null }),
                          done: 'Work queued again',
                        })
                      }
                    >
                      Retry
                    </Button>
                  )
                ) : null,
            },
          ]}
          footer={<Pager page={page} more={rows.length === PAGE_SIZE} onPage={setPage} />}
        />
      </div>
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(undefined)} write={write} />
    </Card>
  );
}
