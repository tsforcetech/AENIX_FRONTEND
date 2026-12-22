import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { formatDateTime } from '@/shared/utils/format';

/**
 * Background workers & automation monitoring (FE-INT-07-A). Paths, shapes and permission codes from
 * AENIX handoff `api/automation.md`, `source/AutomationEndpoints.md`, AutomationDtosAndInterfaces.cs
 * and AutomationModels.cs (contract 1.0.0-p12-002). Value lists are the server's validation sets
 * (SchedulerService.cs, BackgroundJobQueueService.cs, AutomationHandlerKeys).
 */
export const AUTO = '/api/v1/automation';
export const AUTO_KEY = ['automation'] as const;

export const PERM = {
  dashboard: 'automation.dashboard.view',
  health: 'automation.health.view',
  jobsView: 'automation.jobs.view',
  jobsManage: 'automation.jobs.manage',
  jobsRun: 'automation.jobs.run',
  schedulesView: 'automation.schedules.view',
  schedulesManage: 'automation.schedules.manage',
  resolveMisfire: 'automation.schedules.resolve_misfire',
  executionsView: 'automation.executions.view',
  executionsRetry: 'automation.executions.retry',
  executionsCancel: 'automation.executions.cancel',
  deadLettersView: 'automation.dead_letters.view',
} as const;

export interface AutomationHealth {
  overallStatus: string;
  sqlConnected: boolean;
  queueAccessible: boolean;
  activeWorkers: number;
  staleWorkers: number;
  queuedCount: number;
  runningCount: number;
  retryScheduledCount: number;
  deadLetterCount: number;
  outboxPendingCount: number;
  oldestPendingAgeSeconds: number | null;
  subsystems: Record<string, string>;
  checkedAtUtc: string;
}

export interface WorkerInstance {
  id: string;
  workerCode: string;
  machineName: string;
  status: string;
  lastHeartbeatUtc: string;
  startedAtUtc: string;
  stoppedAtUtc: string | null;
  activeJobCount: number;
  maxConcurrency: number;
}

export interface JobDefinition {
  id: string;
  jobCode: string;
  jobName: string;
  category: string;
  handlerKey: string;
  description: string | null;
  isActive: boolean;
  isSystemOnly: boolean;
  maxAttempts: number;
  priority: number;
  misfirePolicy: string;
  updatedAtUtc: string;
}

export interface JobSchedule {
  id: string;
  jobDefinitionId: string;
  scheduleName: string;
  scheduleType: string;
  scheduleExpression: string;
  timeZoneId: string;
  nextExecutionUtc: string | null;
  lastExecutedAtUtc: string | null;
  misfirePolicy: string;
  status: string;
}

export interface JobWorkItem {
  id: string;
  jobCode: string;
  handlerKey: string;
  scheduleId: string | null;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  executionIdentityType: string;
  resultSummary: string | null;
  failureCategory: string | null;
  lastError: string | null;
  availableAtUtc: string;
  createdAtUtc: string;
  startedAtUtc: string | null;
  completedAtUtc: string | null;
}

export interface JobExecutionAttempt {
  id: string;
  attemptNumber: number;
  workerCode: string;
  status: string;
  failureCategory: string | null;
  errorMessage: string | null;
  startedAtUtc: string;
  completedAtUtc: string | null;
  durationMs: number | null;
}

export interface ScheduledJobMisfire {
  id: string;
  scheduleId: string;
  occurrenceUtc: string;
  status: string;
  resolvedAtUtc: string | null;
  resolutionNotes: string | null;
  createdAtUtc: string;
}

export interface DeadLetterRecord {
  id: string;
  workItemId: string;
  jobCode: string;
  handlerKey: string;
  failureCategory: string;
  diagnosticSummary: string;
  attemptCount: number;
  status: string;
  resolutionNotes: string | null;
  createdAtUtc: string;
  resolvedAtUtc: string | null;
}

/** AutomationHandlerKeys.Allowed. */
export const HANDLER_KEYS = [
  'outbox.dispatch',
  'billing.recurring',
  'billing.warehouse_storage',
  'billing.handling_events',
  'reports.scheduled',
  'reports.export_async',
  'documents.generate_async',
  'portals.submission_recover',
  'notifications.invitation_deliver',
  'reminders.workflow_alerts',
  'maintenance.retention_cleanup',
] as const;

export const HANDLER_LABEL: Record<string, string> = {
  'outbox.dispatch': 'Send queued system events',
  'billing.recurring': 'Recurring billing',
  'billing.warehouse_storage': 'Warehouse storage billing',
  'billing.handling_events': 'Handling charges billing',
  'reports.scheduled': 'Scheduled report',
  'reports.export_async': 'Report export',
  'documents.generate_async': 'Document generation',
  'portals.submission_recover': 'Portal submission recovery',
  'notifications.invitation_deliver': 'Portal invitation delivery',
  'reminders.workflow_alerts': 'Workflow reminders',
  'maintenance.retention_cleanup': 'Data retention clean-up',
};
export const handlerLabel = (k: string) => HANDLER_LABEL[k.toLowerCase()] ?? k;

/**
 * Jobs that create financial records (billable charges via the billing ledger). They are never started,
 * retried or scheduled from this monitor (FIN-001; API-ISS-021): billing runs belong to the billing
 * workbench. An unknown handler is treated the same way (deny by default).
 */
export function isFinanceHandler(handlerKey: string | null | undefined): boolean {
  const k = (handlerKey ?? '').trim().toLowerCase();
  return !k || k.startsWith('billing.') || !(HANDLER_KEYS as readonly string[]).includes(k);
}

/**
 * Handlers that can be started by hand without a source record or typed payload (the endpoint's
 * ValidateHandlerPayload requires one for the others, which are started from their own screens).
 */
const RUNNABLE_WITHOUT_PAYLOAD = new Set([
  'outbox.dispatch',
  'reminders.workflow_alerts',
  'maintenance.retention_cleanup',
]);

/** Why "Run now" is not offered for a job, or undefined when it can be offered. */
export function runNowBlocker(job: Pick<JobDefinition, 'handlerKey' | 'isActive' | 'isSystemOnly'>) {
  if (isFinanceHandler(job.handlerKey))
    return 'Billing jobs create charges and are started from the billing workbench.';
  if (!job.isActive) return 'This job is switched off.';
  if (job.isSystemOnly) return 'Only the system starts this job.';
  if (!RUNNABLE_WITHOUT_PAYLOAD.has(job.handlerKey.toLowerCase()))
    return 'This job needs a record to work on and is started from its own screen.';
  return undefined;
}

/** SchedulerService.ValidScheduleTypes / ValidMisfirePolicies. */
export const SCHEDULE_TYPES = ['OneTime', 'Interval', 'Daily', 'Weekly', 'Monthly'] as const;
export type ScheduleType = (typeof SCHEDULE_TYPES)[number];
export const MISFIRE_POLICIES = ['RunOnce', 'Skip', 'CatchUp', 'ManualIntervention'] as const;
export const MISFIRE_LABEL: Record<string, string> = {
  RunOnce: 'Run once when back',
  Skip: 'Skip missed runs',
  CatchUp: 'Catch up every missed run',
  ManualIntervention: 'Ask an administrator',
};
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Execution states in which the server accepts a retry / a cancel (BackgroundJobQueueService). */
export const RETRYABLE = ['Failed', 'DeadLettered', 'RetryScheduled'];
export const CANCELLABLE = ['Queued', 'RetryScheduled', 'Claimed', 'Running'];
export const EXECUTION_STATUSES = [
  'Queued',
  'Running',
  'RetryScheduled',
  'Succeeded',
  'Failed',
  'DeadLettered',
  'CancelRequested',
  'Cancelled',
  'Skipped',
];

export interface ScheduleInput {
  type: ScheduleType;
  /** OneTime: local Dubai date-time "yyyy-mm-ddThh:mm". */
  at?: string;
  minutes?: string;
  time?: string;
  weekday?: string;
  /** Monthly: "1".."31" or "END". */
  day?: string;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Builds the server's schedule expression (SchedulerService.ComputeNextOccurrenceUtc), or an error. */
export function buildExpression(s: ScheduleInput): { expression?: string; error?: string } {
  switch (s.type) {
    case 'OneTime': {
      if (!s.at || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s.at))
        return { error: 'Choose the date and time.' };
      const utc = new Date(`${s.at}:00+04:00`);
      if (Number.isNaN(utc.getTime())) return { error: 'Choose a valid date and time.' };
      return { expression: `ONCE:${utc.toISOString().replace('.000', '')}` };
    }
    case 'Interval': {
      const n = Number(s.minutes);
      if (!/^\d+$/.test(s.minutes ?? '') || n < 1)
        return { error: 'Enter the number of minutes (1 or more).' };
      return { expression: `INTERVAL:${n}` };
    }
    case 'Daily':
      return s.time && HHMM.test(s.time) ? { expression: `DAILY:${s.time}` } : { error: 'Choose the time.' };
    case 'Weekly':
      if (!s.weekday || !WEEKDAYS.includes(s.weekday)) return { error: 'Choose the day of the week.' };
      return s.time && HHMM.test(s.time)
        ? { expression: `WEEKLY:${s.weekday}@${s.time}` }
        : { error: 'Choose the time.' };
    case 'Monthly': {
      const ok = s.day === 'END' || (/^\d{1,2}$/.test(s.day ?? '') && +s.day! >= 1 && +s.day! <= 31);
      if (!ok) return { error: 'Choose the day of the month.' };
      return s.time && HHMM.test(s.time)
        ? { expression: `MONTHLY:${s.day}@${s.time}` }
        : { error: 'Choose the time.' };
    }
  }
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

/** Plain-English description of a schedule expression; falls back to the raw text. */
export function describeSchedule(type: string, expression: string): string {
  const [, rest = ''] = expression.match(/^[A-Z]+:(.*)$/i) ?? [];
  const t = type.toLowerCase();
  if (t === 'onetime') return `Once, ${formatDateTime(rest)}`;
  if (t === 'interval') {
    const n = Number(rest);
    if (!n) return expression;
    return n % 60 === 0
      ? `Every ${n === 60 ? 'hour' : `${n / 60} hours`}`
      : `Every ${n} minute${n === 1 ? '' : 's'}`;
  }
  if (t === 'daily') return `Every day at ${rest}`;
  if (t === 'weekly') {
    const [day, time] = rest.split('@');
    return `Every ${day} at ${time}`;
  }
  if (t === 'monthly') {
    const [day, time] = rest.split('@');
    return day?.toUpperCase() === 'END'
      ? `Last day of every month at ${time}`
      : `Every month on the ${ordinal(Number(day))} at ${time}`;
  }
  return expression;
}

/** "1 h 5 min", "42 s", "850 ms". */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min${s % 60 ? ` ${s % 60} s` : ''}`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

export function useAutoGet<T>(
  path: string,
  enabled = true,
  query?: Record<string, string | number | undefined>,
  refetchInterval?: number,
) {
  return useQuery<T>({
    queryKey: [...AUTO_KEY, path, query ?? {}],
    enabled,
    retry: false,
    refetchInterval,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal, query }),
  });
}

/** Jobs a schedule can be created for here: not finance, switched on, and needing no record or payload. */
export const schedulable = (job: Pick<JobDefinition, 'handlerKey' | 'isActive'>) =>
  job.isActive &&
  !isFinanceHandler(job.handlerKey) &&
  RUNNABLE_WITHOUT_PAYLOAD.has(job.handlerKey.toLowerCase());

// ---------- DELTA-1221: handler catalogue (BE-088) and outbox monitor (BE-086) ----------

/** GET /automation/handlers — AutomationHandlerCatalogueItemDto. */
export interface HandlerCatalogueItem {
  handlerKey: string;
  displayName: string;
  category: string;
  requiredPermission: string;
  affectsFinance: boolean;
  requiresExplicitApproval: boolean;
  isEnabledInConfiguration: boolean;
  payloadSchemaDescription: string;
  supportedSourceResourceType: string | null;
}

/**
 * The server catalogue tightens "Run now": a handler that affects finance, needs explicit approval or is
 * switched off in this server's configuration is never offered, whatever the job row says.
 */
export function catalogueBlocker(item: HandlerCatalogueItem | undefined): string | undefined {
  if (!item) return undefined;
  if (item.affectsFinance) return 'Billing jobs create charges and are started from the billing workbench.';
  if (!item.isEnabledInConfiguration) return 'This kind of job is switched off on this server.';
  if (item.requiresExplicitApproval) return 'This job needs explicit approval and is not started from here.';
  return undefined;
}

/** GET /automation/outbox — OutboxMessageSummaryDto. */
export interface OutboxMessage {
  id: string;
  eventType: string;
  aggregateType: string | null;
  aggregateId: string | null;
  status: string;
  retryCount: number;
  maxRetries: number;
  failureCategory: string | null;
  lastError: string | null;
  availableAtUtc: string;
  nextAttemptAtUtc: string | null;
  createdAtUtc: string;
  processedAtUtc: string | null;
}

/** OutboxProcessorService statuses. */
export const OUTBOX_STATUSES = [
  'Pending',
  'Processing',
  'Processed',
  'RetryScheduled',
  'Failed',
  'DeadLettered',
  'Quarantined',
] as const;
export const OUTBOX_STATUS_LABEL: Record<string, string> = {
  Pending: 'Waiting',
  Processing: 'Processing',
  Processed: 'Done',
  Dispatched: 'Done',
  RetryScheduled: 'Retry scheduled',
  Failed: 'Failed',
  DeadLettered: 'Gave up',
  Quarantined: 'Set aside',
};
/** RetryOutboxMessageAsync resets only these (409 for processed / processing). */
const OUTBOX_RETRYABLE = new Set(['Failed', 'DeadLettered', 'Quarantined', 'RetryScheduled']);
export const outboxCanRetry = (status: string) => OUTBOX_RETRYABLE.has(status);

/** Event types written by the outbox producers (WORKER-OPS-001 §2). */
export const OUTBOX_EVENT_LABEL: Record<string, string> = {
  QuotationIssued: 'Quotation issued',
  JobStatusChanged: 'Job status changed',
  SalesInvoicePosted: 'Sales invoice posted',
  PurchaseOrderIssued: 'Purchase order issued',
  DocumentShared: 'Document shared',
  PortalSubmissionApproved: 'Portal submission approved',
  BillingExceptionDetected: 'Billing exception raised',
  'documents.artifact.deliver': 'Document email',
  'portal.invitation.deliver': 'Portal invitation email',
};
export const outboxEventLabel = (t: string) =>
  OUTBOX_EVENT_LABEL[t] ?? t.replace(/[._]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
