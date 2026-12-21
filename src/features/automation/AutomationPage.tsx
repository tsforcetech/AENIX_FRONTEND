import { Activity, Pause, Play, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { KpiCard } from '@/shared/ui/KpiCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime, formatRelative } from '@/shared/utils/format';
import { ActionDialog, newIdempotencyKey, useOpsWrite, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { ConfirmDialog, FormDialog, Problem, type ConfirmSpec } from '@/features/finance/accounts-d-ui';
import { ErrorNote } from '@/features/master-data/master-ui';
import {
  AUTO,
  AUTO_KEY,
  HANDLER_KEYS,
  MISFIRE_LABEL,
  MISFIRE_POLICIES,
  PERM,
  SCHEDULE_TYPES,
  WEEKDAYS,
  buildExpression,
  catalogueBlocker,
  describeSchedule,
  formatDuration,
  handlerLabel,
  isFinanceHandler,
  runNowBlocker,
  schedulable,
  useAutoGet,
  type AutomationHealth,
  type HandlerCatalogueItem,
  type JobDefinition,
  type JobSchedule,
  type ScheduleInput,
  type ScheduleType,
  type WorkerInstance,
} from './automation-api';
import { DeadLettersTab, ExecutionsTab, MisfiresTab } from './automation-work';
import { HandlersTab, OutboxTab } from './automation-delta';
import { PostConfirm, type PostSpec } from '@/features/notifications/PostConfirm';

type Tab =
  'overview' | 'jobs' | 'handlers' | 'schedules' | 'executions' | 'outbox' | 'misfires' | 'dead-letters';

/**
 * Automation monitor (FE-INT-07-A): health and workers, jobs, schedules, executions, misfires and
 * dead letters. Each section shows only when the account holds its view permission; the server
 * re-checks every call. Billing (finance) jobs are monitored but never started from here.
 */
export function AutomationPage() {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, p);
  const tabs: { value: Tab; label: string; perm: string[] }[] = [
    { value: 'overview', label: 'Overview', perm: [PERM.health, PERM.dashboard] },
    { value: 'jobs', label: 'Jobs', perm: [PERM.jobsView] },
    { value: 'handlers', label: 'Kinds of work', perm: [PERM.jobsView] },
    { value: 'schedules', label: 'Schedules', perm: [PERM.schedulesView] },
    { value: 'executions', label: 'Runs', perm: [PERM.executionsView] },
    { value: 'outbox', label: 'System events', perm: [PERM.executionsView] },
    { value: 'misfires', label: 'Missed runs', perm: [PERM.schedulesView] },
    { value: 'dead-letters', label: 'Failed work', perm: [PERM.deadLettersView] },
  ];
  const visible = tabs.filter((t) => t.perm.some(can));
  const [tab, setTab] = useState<Tab>(visible[0]?.value ?? 'overview');
  const [jobFilter, setJobFilter] = useState('');
  return (
    <div>
      <PageHeader
        title="Automation monitor"
        description="Background workers, scheduled jobs and their runs. Times are Dubai time."
        crumbs={[{ label: 'Administration' }, { label: 'Automation monitor' }]}
      />
      {visible.length === 0 ? (
        <StatusMessage
          kind="denied"
          title="Access denied"
          description="You do not have permission to view any part of the automation monitor."
        />
      ) : (
        <>
          <Tabs label="Section" value={tab} onChange={(v) => setTab(v as Tab)} items={visible} />
          <div className="mt-4">
            {tab === 'overview' ? <OverviewTab /> : null}
            {tab === 'jobs' ? (
              <JobsTab
                onRan={(code) => {
                  setJobFilter(code);
                  if (can(PERM.executionsView)) setTab('executions');
                }}
              />
            ) : null}
            {tab === 'handlers' ? <HandlersTab /> : null}
            {tab === 'outbox' ? <OutboxTab /> : null}
            {tab === 'schedules' ? <SchedulesTab /> : null}
            {tab === 'executions' ? <ExecutionsTab jobFilter={jobFilter} onJobFilter={setJobFilter} /> : null}
            {tab === 'misfires' ? <MisfiresTab /> : null}
            {tab === 'dead-letters' ? <DeadLettersTab /> : null}
          </div>
        </>
      )}
    </div>
  );
}

const SUBSYSTEM_LABEL: Record<string, string> = {
  SqlConnectivity: 'Database',
  JobQueue: 'Job queue',
  WorkerPool: 'Workers',
  EmailProvider: 'Email provider',
};

function ageText(seconds: number | null) {
  if (seconds == null) return 'None waiting';
  return formatDuration(Math.round(seconds * 1000));
}

function OverviewTab() {
  const { principal } = useSession();
  const health = useAutoGet<AutomationHealth>(
    `${AUTO}/health`,
    hasPermission(principal, PERM.health),
    undefined,
    30_000,
  );
  const workers = useAutoGet<WorkerInstance[]>(
    `${AUTO}/workers`,
    hasPermission(principal, PERM.dashboard),
    undefined,
    30_000,
  );
  const h = health.data;
  return (
    <div className="space-y-6">
      {hasPermission(principal, PERM.health) ? (
        health.error ? (
          <ErrorNote error={health.error} />
        ) : !h ? (
          <StatusMessage kind="loading" title="Checking automation health…" />
        ) : (
          <section aria-label="Health" className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Activity aria-hidden="true" className="size-5 text-fg-muted" />
              <p className="text-body-s">
                Overall: <StatusBadge status={h.overallStatus} />
              </p>
              <p className="text-caption text-fg-muted">Checked {formatDateTime(h.checkedAtUtc)}</p>
              <Button
                size="sm"
                variant="ghost"
                icon={<RefreshCw aria-hidden="true" />}
                busy={health.isFetching}
                onClick={() => {
                  void health.refetch();
                  void workers.refetch();
                }}
              >
                Refresh
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Workers running"
                value={h.activeWorkers}
                footnote={h.staleWorkers ? `${h.staleWorkers} not responding` : 'All responding'}
              />
              <KpiCard
                label="Waiting to run"
                value={h.queuedCount}
                footnote={`Oldest: ${ageText(h.oldestPendingAgeSeconds)}`}
              />
              <KpiCard
                label="Running now"
                value={h.runningCount}
                footnote={`${h.retryScheduledCount} waiting to retry`}
              />
              <KpiCard
                label="Failed work"
                value={h.deadLetterCount}
                footnote={`${h.outboxPendingCount} system events waiting to send`}
              />
            </div>
            <Card>
              <CardHeader title="Parts of the system" />
              <CardBody>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(h.subsystems).map(([k, v]) => (
                    <li
                      key={k}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle px-3 py-2"
                    >
                      <span className="text-body-s">{SUBSYSTEM_LABEL[k] ?? k}</span>
                      <StatusBadge status={v} />
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </section>
        )
      ) : null}
      {hasPermission(principal, PERM.dashboard) ? (
        <Card>
          <CardHeader title="Workers" description="Each worker reports a heartbeat while it is running." />
          <div className="mt-4">
            <DataTable
              caption="Workers"
              rows={workers.data}
              loading={workers.isPending}
              error={workers.error}
              rowKey={(w) => w.id}
              emptyTitle="No workers have reported yet"
              emptyDescription="Workers appear here after the background service starts."
              columns={[
                {
                  key: 'w',
                  header: 'Worker',
                  cell: (w) => (
                    <span>
                      <span className="font-medium">{w.workerCode}</span>
                      <span className="block text-caption text-fg-muted">{w.machineName}</span>
                    </span>
                  ),
                },
                { key: 's', header: 'Status', cell: (w) => <StatusBadge status={w.status} /> },
                {
                  key: 'hb',
                  header: 'Last heartbeat',
                  cell: (w) => (
                    <span title={formatDateTime(w.lastHeartbeatUtc)}>
                      {formatRelative(w.lastHeartbeatUtc)}
                    </span>
                  ),
                },
                {
                  key: 'load',
                  header: 'Busy',
                  align: 'right',
                  cell: (w) => (
                    <span className="tabular-nums">
                      {w.activeJobCount} / {w.maxConcurrency}
                    </span>
                  ),
                },
                {
                  key: 'st',
                  header: 'Started',
                  cell: (w) => formatDateTime(w.startedAtUtc),
                  hideOnMobile: true,
                },
              ]}
            />
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function JobsTab({ onRan }: { onRan: (jobCode: string) => void }) {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, p);
  const jobs = useAutoGet<JobDefinition[]>(`${AUTO}/jobs`);
  // BE-088: the server's handler catalogue tightens which jobs may be started here.
  const handlers = useAutoGet<HandlerCatalogueItem[]>(`${AUTO}/handlers`);
  const handlerOf = (key: string) =>
    (handlers.data ?? []).find((h) => h.handlerKey.toLowerCase() === key.toLowerCase());
  const write = useOpsWrite(AUTO_KEY);
  const [run, setRun] = useState<PostSpec>();
  const [action, setAction] = useState<ActionSpec>();

  const newJob: ActionSpec = {
    title: 'New background job',
    description: 'Register a job so it can be scheduled. Billing jobs are set up by the billing team.',
    schema: 'CreateJobDefinitionRequest',
    include: [
      'jobCode',
      'jobName',
      'category',
      'handlerKey',
      'description',
      'maxAttempts',
      'priority',
      'misfirePolicy',
      'isSystemOnly',
    ],
    extra: {
      requiredPermission: null,
      maxExecutionDurationSeconds: 300,
      baseRetryDelaySeconds: 30,
      maxRetryDelaySeconds: 3600,
      concurrencyLimit: 1,
    },
    initial: { maxAttempts: 5, priority: 100, misfirePolicy: 'RunOnce' },
    required: ['maxAttempts', 'priority', 'misfirePolicy'],
    options: {
      handlerKey: HANDLER_KEYS.filter((k) => !isFinanceHandler(k)).map((k) => ({
        value: k,
        label: handlerLabel(k),
      })),
      misfirePolicy: MISFIRE_POLICIES.map((m) => ({ value: m, label: MISFIRE_LABEL[m] ?? m })),
    },
    labels: {
      jobCode: 'Job code',
      jobName: 'Name',
      handlerKey: 'What it does',
      maxAttempts: 'Attempts before giving up',
      priority: 'Priority (lower runs first)',
      misfirePolicy: 'If a run is missed',
      isSystemOnly: 'Only the system may start it',
    },
    hints: {
      jobCode: 'A short unique code, e.g. DAILY-REMINDERS. Saving an existing code updates that job.',
    },
    path: `${AUTO}/jobs`,
    submitLabel: 'Save job',
    done: 'Job saved',
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <p className="text-body-s text-fg-muted">Jobs the background service knows how to run.</p>
        {can(PERM.jobsManage) ? (
          <Button icon={<Plus aria-hidden="true" />} onClick={() => setAction(newJob)}>
            New job
          </Button>
        ) : null}
      </div>
      <div className="mt-4">
        <DataTable
          caption="Background jobs"
          rows={jobs.data}
          loading={jobs.isPending}
          error={jobs.error}
          onRetry={() => void jobs.refetch()}
          rowKey={(j) => j.id}
          emptyTitle="No jobs registered"
          emptyDescription="Jobs are added by the system set-up or by an administrator with job rights."
          columns={[
            {
              key: 'j',
              header: 'Job',
              cell: (j) => (
                <span>
                  <span className="font-medium">{j.jobName}</span>
                  <span className="block text-caption text-fg-muted">
                    {j.jobCode} · {handlerLabel(j.handlerKey)}
                  </span>
                </span>
              ),
            },
            { key: 'c', header: 'Category', cell: (j) => j.category || '—', hideOnMobile: true },
            {
              key: 's',
              header: 'Status',
              cell: (j) => (
                <span className="flex flex-wrap gap-1">
                  {j.isActive ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
                  {j.isSystemOnly ? <Badge tone="info">System only</Badge> : null}
                  {isFinanceHandler(j.handlerKey) ? <Badge tone="warning">Billing</Badge> : null}
                </span>
              ),
            },
            {
              key: 'm',
              header: 'If missed',
              cell: (j) => MISFIRE_LABEL[j.misfirePolicy] ?? j.misfirePolicy,
              hideOnMobile: true,
            },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (j) => {
                if (!can(PERM.jobsRun)) return null;
                const blocker = runNowBlocker(j) ?? catalogueBlocker(handlerOf(j.handlerKey));
                return blocker ? (
                  <span className="text-caption text-fg-muted">{blocker}</span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Play aria-hidden="true" />}
                    aria-label={`Run now: ${j.jobName}`}
                    onClick={() =>
                      setRun({
                        title: `Run “${j.jobName}” now?`,
                        message:
                          'The job is queued straight away and a worker picks it up within a minute. Pressing again for the same request does not start a second run.',
                        confirm: 'Run now',
                        path: `${AUTO}/jobs/${encodeURIComponent(j.jobCode)}/run`,
                        // One idempotency key per confirmation, so a repeated click is the same request.
                        body: {
                          payloadJson: null,
                          sourceResourceType: null,
                          sourceResourceId: null,
                          idempotencyKey: newIdempotencyKey(),
                        },
                        done: `${j.jobName} queued`,
                        conflict:
                          'This job is already queued or running. Wait for that run to finish before starting another.',
                        onDone: () => onRan(j.jobCode),
                      })
                    }
                  >
                    Run now
                  </Button>
                );
              },
            },
          ]}
        />
      </div>
      <PostConfirm spec={run} onClose={() => setRun(undefined)} writeKey={AUTO_KEY} />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Card>
  );
}

function SchedulesTab() {
  const { principal } = useSession();
  const can = (p: string) => hasPermission(principal, p);
  const schedules = useAutoGet<JobSchedule[]>(`${AUTO}/schedules`);
  const jobs = useAutoGet<JobDefinition[]>(`${AUTO}/jobs`, can(PERM.jobsView));
  const write = useOpsWrite(AUTO_KEY);
  const toast = useToast();
  const [confirm, setConfirm] = useState<ConfirmSpec>();
  const [creating, setCreating] = useState(false);
  const jobById = new Map((jobs.data ?? []).map((j) => [j.id, j]));
  const manage = can(PERM.schedulesManage);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <p className="text-body-s text-fg-muted">When each job runs automatically.</p>
        {manage && can(PERM.jobsView) ? (
          <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
            New schedule
          </Button>
        ) : null}
      </div>
      <div className="mt-4">
        <DataTable
          caption="Job schedules"
          rows={schedules.data}
          loading={schedules.isPending}
          error={schedules.error}
          onRetry={() => void schedules.refetch()}
          rowKey={(s) => s.id}
          emptyTitle="No schedules yet"
          emptyDescription={manage ? 'Add a schedule to run a job automatically.' : undefined}
          columns={[
            {
              key: 'n',
              header: 'Schedule',
              cell: (s) => (
                <span>
                  <span className="font-medium">{s.scheduleName}</span>
                  <span className="block text-caption text-fg-muted">
                    {jobById.get(s.jobDefinitionId)?.jobName ?? 'Job'}
                  </span>
                </span>
              ),
            },
            { key: 'w', header: 'When', cell: (s) => describeSchedule(s.scheduleType, s.scheduleExpression) },
            {
              key: 'nx',
              header: 'Next run',
              cell: (s) => (s.status === 'Active' ? formatDateTime(s.nextExecutionUtc) : '—'),
            },
            {
              key: 'l',
              header: 'Last run',
              cell: (s) => formatDateTime(s.lastExecutedAtUtc),
              hideOnMobile: true,
            },
            { key: 's', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (s) => {
                if (!manage) return null;
                const finance = isFinanceHandler(jobById.get(s.jobDefinitionId)?.handlerKey);
                if (s.status === 'Active')
                  return (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Pause aria-hidden="true" />}
                      aria-label={`Pause ${s.scheduleName}`}
                      onClick={() =>
                        setConfirm({
                          title: `Pause “${s.scheduleName}”?`,
                          description: 'The job stops running automatically until you resume the schedule.',
                          confirm: 'Pause schedule',
                          path: `${AUTO}/schedules/${encodeURIComponent(s.id)}/pause`,
                          body: () => undefined,
                          done: 'Schedule paused',
                        })
                      }
                    >
                      Pause
                    </Button>
                  );
                if (s.status === 'Paused')
                  return finance ? (
                    <span className="text-caption text-fg-muted">Resumed from the billing workbench</span>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Play aria-hidden="true" />}
                      aria-label={`Resume ${s.scheduleName}`}
                      busy={write.isPending && write.variables?.path.includes(s.id)}
                      onClick={() =>
                        write.mutate(
                          { method: 'post', path: `${AUTO}/schedules/${encodeURIComponent(s.id)}/resume` },
                          { onSuccess: () => toast({ title: 'Schedule resumed' }) },
                        )
                      }
                    >
                      Resume
                    </Button>
                  );
                return null;
              },
            },
          ]}
        />
      </div>
      {write.error && !confirm ? (
        <div className="p-5">
          <ErrorNote error={write.error} />
        </div>
      ) : null}
      <ConfirmDialog spec={confirm} onClose={() => setConfirm(undefined)} write={write} />
      {creating ? (
        <ScheduleDialog jobs={(jobs.data ?? []).filter(schedulable)} onClose={() => setCreating(false)} />
      ) : null}
    </Card>
  );
}

function ScheduleDialog({ jobs, onClose }: { jobs: JobDefinition[]; onClose: () => void }) {
  const write = useOpsWrite(AUTO_KEY);
  const toast = useToast();
  const [jobId, setJobId] = useState(jobs.length === 1 ? jobs[0]!.id : '');
  const [name, setName] = useState('');
  const [misfire, setMisfire] = useState('RunOnce');
  const [s, setS] = useState<ScheduleInput>({
    type: 'Daily',
    time: '06:00',
    weekday: 'Monday',
    day: '1',
    minutes: '60',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof ScheduleInput) => (e: { target: { value: string } }) =>
    setS((p) => ({ ...p, [k]: e.target.value }));
  const built = buildExpression(s);
  return (
    <FormDialog
      open
      size="lg"
      title="New schedule"
      description="Times are Dubai time."
      onClose={() => {
        write.reset();
        onClose();
      }}
      error={write.error}
      busy={write.isPending}
      submit="Create schedule"
      onSubmit={() => {
        const p = !jobId ? 'Choose the job.' : !name.trim() ? 'Enter a name for the schedule.' : built.error;
        setProblem(p);
        if (p) return;
        write.mutate(
          {
            method: 'post',
            path: `${AUTO}/schedules`,
            body: {
              jobDefinitionId: jobId,
              scheduleName: name.trim(),
              scheduleType: s.type,
              scheduleExpression: built.expression,
              timeZoneId: 'Asia/Dubai',
              effectiveFromUtc: null,
              effectiveToUtc: null,
              misfirePolicy: misfire,
              payloadJson: null,
            },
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
      {jobs.length === 0 ? (
        <StatusMessage
          kind="empty"
          title="No job can be scheduled here"
          description="Only switched-on jobs that need no record to work on can be scheduled from this screen. Billing and report schedules are set up in their own areas."
        />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="Job"
          required
          value={jobId}
          onChange={(e) => setJobId(e.target.value)}
          placeholder="Choose…"
          options={jobs.map((j) => ({ value: j.id, label: `${j.jobName} (${j.jobCode})` }))}
        />
        <TextField label="Schedule name" required value={name} onChange={(e) => setName(e.target.value)} />
        <SelectField
          label="Repeats"
          required
          value={s.type}
          onChange={(e) => setS((p) => ({ ...p, type: e.target.value as ScheduleType }))}
          options={SCHEDULE_TYPES.map((t) => ({
            value: t,
            label: {
              OneTime: 'Once',
              Interval: 'Every few minutes',
              Daily: 'Daily',
              Weekly: 'Weekly',
              Monthly: 'Monthly',
            }[t],
          }))}
        />
        {s.type === 'OneTime' ? (
          <TextField
            label="Date and time"
            required
            type="datetime-local"
            value={s.at ?? ''}
            onChange={set('at')}
          />
        ) : null}
        {s.type === 'Interval' ? (
          <TextField
            label="Every (minutes)"
            required
            inputMode="numeric"
            value={s.minutes ?? ''}
            onChange={set('minutes')}
          />
        ) : null}
        {s.type === 'Weekly' ? (
          <SelectField
            label="Day of the week"
            required
            value={s.weekday}
            onChange={set('weekday')}
            options={WEEKDAYS.map((d) => ({ value: d, label: d }))}
          />
        ) : null}
        {s.type === 'Monthly' ? (
          <SelectField
            label="Day of the month"
            required
            value={s.day}
            onChange={set('day')}
            options={[
              ...Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
              { value: 'END', label: 'Last day of the month' },
            ]}
          />
        ) : null}
        {s.type === 'Daily' || s.type === 'Weekly' || s.type === 'Monthly' ? (
          <TextField label="Time" required type="time" value={s.time ?? ''} onChange={set('time')} />
        ) : null}
        <SelectField
          label="If a run is missed"
          value={misfire}
          onChange={(e) => setMisfire(e.target.value)}
          options={MISFIRE_POLICIES.map((m) => ({ value: m, label: MISFIRE_LABEL[m] ?? m }))}
        />
      </div>
      {built.expression ? (
        <p className="text-body-s text-fg-muted">Runs: {describeSchedule(s.type, built.expression)}</p>
      ) : null}
      <Problem text={problem} />
    </FormDialog>
  );
}
