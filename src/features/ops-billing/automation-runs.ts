/**
 * GAP-C billing automation runs (contract openapi-v1.json, tag "Billing Automation"):
 *   GET  /api/v1/billing/automation-runs?page&pageSize   → RecurringBillingRun[]      (billing.automation.view)
 *   GET  /api/v1/billing/automation-runs/{runId}/items   → RecurringBillingRunItem[]  (billing.automation.view)
 *   POST /api/v1/billing/automation-runs/run             → RecurringBillingRun        (billing.automation.run)
 * Permission codes are the ones the backend checks (AutomationEndpoints.cs). The run request has no
 * dry-run or preview flag: a run creates billable charges (never ledger postings, FIN-001).
 */
export const RUNS = '/api/v1/billing/automation-runs';
export const RUN_PERM = { view: 'billing.automation.view', run: 'billing.automation.run' } as const;

/** RecurringBillingRun. */
export interface BillingRun {
  id: string;
  workItemId?: string | null;
  scheduleId?: string | null;
  runType: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  status: string;
  totalEvaluated?: number | string;
  chargesCreated?: number | string;
  alreadyProcessed?: number | string;
  skippedIneligible?: number | string;
  exceptionCount?: number | string;
  correlationId?: string;
  startedAtUtc?: string;
  completedAtUtc?: string | null;
}

/** RecurringBillingRunItem. */
export interface BillingRunItem {
  id: string;
  runId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  customerId: string | null;
  contractId: string | null;
  billableChargeId: string | null;
  outcome: string;
  errorCode: string | null;
  message: string | null;
  createdAtUtc: string;
}

/** Run types the service accepts (RecurringBillingAutomationService.cs; anything else is rejected). */
export const RUN_TYPES = [
  { value: 'ContractRecurring', label: 'Contract recurring charges' },
  { value: 'WarehouseStorage', label: 'Warehouse storage' },
  { value: 'HandlingOperational', label: 'Warehouse handling' },
] as const;
export const runTypeLabel = (t: unknown) =>
  RUN_TYPES.find((x) => x.value === t)?.label ?? String(t ?? '—').replace(/([a-z])([A-Z])/g, '$1 $2');

export const runsPath = (page: number, pageSize: number) => `${RUNS}?page=${page}&pageSize=${pageSize}`;
export const runItemsPath = (runId: string) => `${RUNS}/${encodeURIComponent(runId)}/items`;

export interface RunForm {
  runType: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  contractId: string;
  warehouseId: string;
  customerId: string;
}

/** Problems that stop a run being sent; empty = ready. */
export function runProblems(f: RunForm): string[] {
  const out: string[] = [];
  if (!RUN_TYPES.some((t) => t.value === f.runType)) out.push('Choose what to bill.');
  if (!f.billingPeriodStart || !f.billingPeriodEnd) out.push('Enter the billing period.');
  else if (f.billingPeriodEnd < f.billingPeriodStart) out.push('The period ends before it starts.');
  return out;
}

/**
 * RunRecurringBillingRequest. prorationPolicyMode is never sent: proration follows the approved
 * financial policy on the server (FIN-001), not a value chosen here.
 */
export function runBody(f: RunForm) {
  return {
    runType: f.runType,
    billingPeriodStart: f.billingPeriodStart,
    billingPeriodEnd: f.billingPeriodEnd,
    contractId: f.contractId || null,
    warehouseId: f.warehouseId || null,
    customerId: f.customerId || null,
  };
}

/** Whether there may be another page (the list returns a bare array, no total). */
export const hasMorePages = (rows: readonly unknown[] | undefined, pageSize: number) =>
  (rows?.length ?? 0) >= pageSize;
