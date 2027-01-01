import { isProblemDetailsError } from '@/shared/api/problem-details';

/**
 * GAP-C billing automation runs (contract openapi-v1.json, tag "Billing Automation"):
 *   GET  /api/v1/billing/automation-runs?page&pageSize   → RecurringBillingRun[]      (billing.automation.view)
 *   GET  /api/v1/billing/automation-runs/{runId}/items   → RecurringBillingRunItem[]  (billing.automation.view)
 *   POST /api/v1/billing/automation-runs/run             → RecurringBillingRun        (billing.automation.run)
 * Permission codes are the ones the backend checks (AutomationEndpoints.cs). R3-OPS (backend 38d52f3,
 * BACKEND-FE-DEC28-BILLING-001 / C2): the run request takes `dryRun`. With `dryRun: true` the server
 * answers a read-only preview (status "Preview", isPreview, previewItems, currencyTotals, warnings) and
 * writes nothing — no charges, no run record. Without it a run creates billable charges (never ledger
 * postings, FIN-001). Both need billing.automation.run.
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
  /** Preview fields (only on a dryRun answer). */
  isPreview?: boolean;
  previewItems?: BillingPreviewCandidate[] | null;
  currencyTotals?: BillingPreviewCurrencyTotal[] | null;
  warnings?: string[] | null;
}

/** BillingPreviewCandidateDto. */
export interface BillingPreviewCandidate {
  sourceEntityType: string;
  sourceEntityId: string;
  sourceReference?: string | null;
  customerId?: string | null;
  contractId?: string | null;
  warehouseId?: string | null;
  serviceId?: string | null;
  outcome: string;
  quantity?: number | null;
  unitOfMeasure?: string | null;
  unitRate?: number | null;
  currencyCode?: string | null;
  calculatedAmount?: number | null;
  vatAmount?: number | null;
  grossAmount?: number | null;
  existingChargeId?: string | null;
  errorCode?: string | null;
  message?: string | null;
}

/** BillingPreviewCurrencyTotalDto. */
export interface BillingPreviewCurrencyTotal {
  currencyCode: string;
  eligibleCount: number;
  totalNetAmount: number;
  totalVatAmount: number;
  totalGrossAmount: number;
}

/** BillingPreviewCandidateDto.outcome, in the order the preview lists them, with plain labels. */
export const PREVIEW_OUTCOMES = [
  { value: 'EligibleCandidate', label: 'Would be charged' },
  { value: 'AlreadyProcessed', label: 'Already billed' },
  { value: 'SkippedIneligible', label: 'Not eligible' },
  { value: 'MissingConfiguration', label: 'Missing set-up' },
  { value: 'UnapprovedFinancialPolicy', label: 'Financial policy not approved' },
  { value: 'ValidationFailed', label: 'Failed checks' },
] as const;
export const outcomeLabel = (o: string) =>
  PREVIEW_OUTCOMES.find((x) => x.value === o)?.label ?? o.replace(/([a-z])([A-Z])/g, '$1 $2');

/** Preview candidates grouped by outcome, known outcomes first in contract order, empty groups left out. */
export function groupPreview(items: readonly BillingPreviewCandidate[] | null | undefined) {
  const order: string[] = PREVIEW_OUTCOMES.map((o) => o.value);
  const groups = new Map<string, BillingPreviewCandidate[]>();
  for (const it of items ?? []) {
    const list = groups.get(it.outcome) ?? [];
    list.push(it);
    groups.set(it.outcome, list);
  }
  const rank = (o: string) => (order.includes(o) ? order.indexOf(o) : order.length);
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([outcome, rows]) => ({ outcome, label: outcomeLabel(outcome), rows }));
}

/** True when the server answered a preview (nothing was created). */
export const isPreviewRun = (r: Pick<BillingRun, 'isPreview' | 'status'> | undefined) =>
  !!r && (r.isPreview === true || r.status === 'Preview');

/** The all-zero id the server gives a preview (dryRun): never a stored run. */
export const ZERO_GUID = '00000000-0000-0000-0000-000000000000';

/**
 * A run the server stored (DEC30-CHK, handoff FE-05): a preview answer (zero id, isPreview, status
 * "Preview") is never treated as a run — it has no items endpoint and is never listed or opened.
 */
export const isPersistedRun = (r: Pick<BillingRun, 'id' | 'isPreview' | 'status'> | undefined) =>
  !!r && typeof r.id === 'string' && !!r.id.trim() && r.id.toLowerCase() !== ZERO_GUID && !isPreviewRun(r);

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
export const runItemsPath = (runId: string) => {
  if (!runId || runId.toLowerCase() === ZERO_GUID) throw new Error('A billing preview has no run items.');
  return `${RUNS}/${encodeURIComponent(runId)}/items`;
};

/**
 * The filters each run type reads (RecurringBillingAutomationService at backend 1121f58): contract
 * recurring — customer and contract; warehouse storage — warehouse and customer; handling — customer.
 * A filter a type does not read is not sent, so a hidden choice can never narrow or refuse a run.
 */
export const RUN_FILTERS: Record<string, readonly ('contractId' | 'warehouseId' | 'customerId')[]> = {
  ContractRecurring: ['customerId', 'contractId'],
  WarehouseStorage: ['customerId', 'warehouseId'],
  HandlingOperational: ['customerId'],
};
export const runUsesFilter = (runType: string, k: 'contractId' | 'warehouseId' | 'customerId') =>
  (RUN_FILTERS[runType] ?? []).includes(k);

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
export function runBody(f: RunForm, dryRun: boolean) {
  return {
    runType: f.runType,
    billingPeriodStart: f.billingPeriodStart,
    billingPeriodEnd: f.billingPeriodEnd,
    contractId: (runUsesFilter(f.runType, 'contractId') && f.contractId) || null,
    warehouseId: (runUsesFilter(f.runType, 'warehouseId') && f.warehouseId) || null,
    customerId: (runUsesFilter(f.runType, 'customerId') && f.customerId) || null,
    // Always explicit: the server runs billing for real when dryRun is left out.
    dryRun,
  };
}

/**
 * A 403 for a chosen customer, contract or warehouse (the server's "Access denied for requested …"): the
 * run is refused for that filter; it is never widened to everything the user may bill.
 */
export function filterDenial(error: unknown): string | undefined {
  if (!isProblemDetailsError(error) || error.status !== 403) return undefined;
  const m = /requested (customer|contract|warehouse)/i.exec(error.problem.detail ?? '');
  return m ? m[1]!.toLowerCase() : undefined;
}

/** Identity of the inputs a preview was made for: the real run is offered only for the same inputs. */
export const runInputsKey = (f: RunForm) => JSON.stringify(runBody(f, false));

/** Whether there may be another page (the list returns a bare array, no total). */
export const hasMorePages = (rows: readonly unknown[] | undefined, pageSize: number) =>
  (rows?.length ?? 0) >= pageSize;
