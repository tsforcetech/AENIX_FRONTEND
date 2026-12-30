import type { Request } from '@playwright/test';

/**
 * Test harness only (R3-OPS, backend 38d52f3, BACKEND-FE-DEC28-OPERATIONS-BILLING-001): simulates
 * - POST /api/v1/billing/automation-runs/run with `dryRun: true` (read-only preview: nothing is stored);
 *   a real run (no dryRun) falls through to mocks/gap-c.ts;
 * - POST /api/v1/operations/exceptions/{id}/resolve with the source-conditional permission, 409 for
 *   source-controlled domains, stamp and reason/notes checks (WarehouseService.ResolveCentralExceptionAsync);
 * - job conversions: a taken job number (409) and an idempotent replay (`wasExistingConversion: true`).
 * Served only when a spec seeds `state.opsR3`; returns undefined for anything else. Every name and
 * number is fake.
 */
type Rec = Record<string, unknown>;

export interface OpsR3Mock {
  /** Extra preview fields (counts, previewItems, currencyTotals, warnings) for a dryRun answer. */
  preview: Rec;
  /** Exceptions resolve acts on (pass the same array as platform.exceptions). */
  exceptions: Rec[];
  /** When set, every job conversion answers this job as an idempotent replay. */
  replayJob?: Rec;
  /** Job numbers the server reports as taken. */
  takenJobNumbers: string[];
  /** Every write seen here (including ones passed on to the shared mock). */
  writes: { method: string; path: string; body: Rec }[];
}

export interface OpsR3Reply {
  status: number;
  body: unknown;
}

export function opsR3Mock(init: Partial<OpsR3Mock> = {}): OpsR3Mock {
  return { preview: {}, exceptions: [], takenJobNumbers: [], writes: [], ...init };
}

const problem = (status: number, title: string, detail: string): OpsR3Reply => ({
  status,
  body: { title, status, detail },
});
const RESOLVE_PERM: Record<string, string> = {
  Billing: 'operations.billing.exception_manage',
  WarehouseInbound: 'operations.warehouse.discrepancy_dispose',
  WarehouseOutbound: 'operations.warehouse.discrepancy_dispose',
  Procurement: 'finance.invoice.variance_review',
  Portal: 'portal.admin.submissions.review',
};
const ZERO = '00000000-0000-0000-0000-000000000000';

export function handleOpsR3(
  s: OpsR3Mock | undefined,
  req: Request,
  url: URL,
  method: string,
  perms: string[],
): OpsR3Reply | undefined {
  if (!s || method !== 'POST') return undefined;
  const path = url.pathname;
  const has = (p: string) => perms.includes(p);

  if (path === '/api/v1/billing/automation-runs/run') {
    const b = (req.postDataJSON() ?? {}) as Rec;
    if (b.dryRun !== true) return undefined;
    s.writes.push({ method, path, body: b });
    if (!has('billing.automation.run')) return problem(403, 'Forbidden', 'Access denied.');
    return {
      status: 200,
      body: {
        id: ZERO,
        companyId: 'co-1',
        runType: b.runType,
        billingPeriodStart: b.billingPeriodStart,
        billingPeriodEnd: b.billingPeriodEnd,
        status: 'Preview',
        totalEvaluated: 0,
        chargesCreated: 0,
        alreadyProcessed: 0,
        skippedIneligible: 0,
        exceptionCount: 0,
        isPreview: true,
        previewItems: [],
        currencyTotals: [],
        warnings: [],
        ...s.preview,
      },
    };
  }

  const res = path.match(/^\/api\/v1\/operations\/exceptions\/([^/]+)\/resolve$/);
  if (res) {
    const b = (req.postDataJSON() ?? {}) as Rec;
    s.writes.push({ method, path, body: b });
    const e = s.exceptions.find((x) => x.id === res[1]);
    if (!e) return problem(404, 'Not Found', 'Exception not found.');
    const perm = RESOLVE_PERM[String(e.sourceDomain)] ?? 'operations.warehouse.discrepancy_dispose';
    if (!has(perm)) return problem(403, 'Forbidden', `Access denied. Permission '${perm}' is required.`);
    if (!String(b.concurrencyStamp ?? '').trim())
      return problem(400, 'Validation', 'ConcurrencyStamp is required.');
    if (!String(b.resolutionNotes ?? '').trim() && !String(b.reason ?? '').trim())
      return problem(400, 'Validation', 'ResolutionNotes or Reason is required.');
    if (e.sourceDomain !== 'Billing')
      return problem(
        409,
        'Conflict',
        `Exceptions in domain '${String(e.sourceDomain)}' cannot be resolved directly from the general register.`,
      );
    if (e.status === 'Resolved') return problem(409, 'Conflict', 'BillingException is already Resolved.');
    if (b.concurrencyStamp !== e.concurrencyStamp)
      return problem(409, 'Conflict', 'The exception was changed by someone else. Reload and try again.');
    Object.assign(e, {
      status: 'Resolved',
      canResolveIndependently: false,
      resolutionMode: 'AlreadyResolved',
      concurrencyStamp: `${String(e.concurrencyStamp)}-r`,
    });
    return { status: 200, body: e };
  }

  if (
    path === '/api/v1/operations/jobs/from-sales-order' ||
    path === '/api/v1/operations/jobs/from-contract'
  ) {
    const b = (req.postDataJSON() ?? {}) as Rec;
    s.writes.push({ method, path, body: b });
    if (s.takenJobNumbers.includes(String(b.jobNumber)))
      return problem(409, 'Conflict', `Job number '${String(b.jobNumber)}' already exists.`);
    if (s.replayJob) return { status: 201, body: { ...s.replayJob, wasExistingConversion: true } };
    return undefined;
  }
  return undefined;
}
