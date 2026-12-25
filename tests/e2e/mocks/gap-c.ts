import type { Request } from '@playwright/test';

/**
 * Test harness only (GAP-C): simulates the warehouse output read-backs, release-order vendor view,
 * occupancy reconstruction and billing automation runs of contract openapi-v1.json. Served only when
 * `state.gapC` is seeded; returns undefined for anything else so the shared mock answers it. Never
 * used by the app. Every name and number is fake.
 */
type Rec = Record<string, unknown>;

export interface GapCMock {
  grns: Record<string, Rec>;
  releases: Record<string, Rec>;
  /** Saved outputs by id (customer GRN and delivery confirmation). */
  outputs: Record<string, Rec>;
  runs: Rec[];
  runItems: Record<string, Rec[]>;
  /** Writes seen (path + body) and GET paths with query, for assertions. */
  writes: { path: string; body: Rec }[];
  reads: string[];
}

export interface GapCReply {
  status: number;
  body?: unknown;
}

const WH = '/api/v1/operations/warehouse';
const deny = (): GapCReply => ({
  status: 403,
  body: { title: 'Forbidden', status: 403, detail: 'Access denied.' },
});

export function gapCMock(init: Partial<GapCMock> = {}): GapCMock {
  return { grns: {}, releases: {}, outputs: {}, runs: [], runItems: {}, writes: [], reads: [], ...init };
}

export function handleGapC(
  state: GapCMock | undefined,
  req: Request,
  url: URL,
  method: string,
  permissions: string[],
): GapCReply | undefined {
  if (!state) return undefined;
  const path = url.pathname;
  const has = (p: string) => permissions.includes(p);
  const W = (p: string) => has(`operations.warehouse.${p}`);
  const body = () => (req.postDataJSON() ?? {}) as Rec;
  if (method === 'GET') state.reads.push(`${path}${url.search}`);

  // Billing automation runs (billing.automation.view / .run, AutomationEndpoints.cs)
  if (path === '/api/v1/billing/automation-runs' && method === 'GET') {
    if (!has('billing.automation.view')) return deny();
    const page = Number(url.searchParams.get('page') ?? 1);
    const size = Number(url.searchParams.get('pageSize') ?? 50);
    return { status: 200, body: state.runs.slice((page - 1) * size, page * size) };
  }
  const items = path.match(/^\/api\/v1\/billing\/automation-runs\/([^/]+)\/items$/);
  if (items && method === 'GET') {
    if (!has('billing.automation.view')) return deny();
    return { status: 200, body: state.runItems[items[1]] ?? [] };
  }
  if (path === '/api/v1/billing/automation-runs/run' && method === 'POST') {
    if (!has('billing.automation.run')) return deny();
    const b = body();
    state.writes.push({ path, body: b });
    const run = {
      id: `run-${state.runs.length + 1}`,
      runType: b.runType,
      billingPeriodStart: b.billingPeriodStart,
      billingPeriodEnd: b.billingPeriodEnd,
      status: 'Completed',
      totalEvaluated: 3,
      chargesCreated: 2,
      alreadyProcessed: 1,
      skippedIneligible: 0,
      exceptionCount: 0,
      correlationId: 'corr-new',
      startedAtUtc: '2026-12-25T08:00:00Z',
      completedAtUtc: '2026-12-25T08:00:05Z',
    };
    state.runs.unshift(run);
    return { status: 200, body: run };
  }

  if (!path.startsWith(WH)) return undefined;
  const sub = path.slice(WH.length);

  const grn = sub.match(/^\/grns\/([^/]+)$/);
  if (grn && method === 'GET' && state.grns[grn[1]]) return { status: 200, body: state.grns[grn[1]] };
  const gOut = sub.match(/^\/grns\/([^/]+)\/customer-output$/);
  if (gOut && method === 'POST' && state.grns[gOut[1]]) {
    if (!W('customer_grn_output')) return deny();
    state.writes.push({ path, body: body() });
    const saved = Object.values(state.outputs).find((o) => o.grnId === gOut[1]);
    // The generate answer is a short copy; the full record is read back by id.
    return { status: 200, body: saved ? { id: saved.id, customerGrnNumber: saved.customerGrnNumber } : {} };
  }
  const cOut = sub.match(/^\/(customer-outputs|delivery-outputs)\/([^/]+)$/);
  if (cOut && method === 'GET') {
    if (!W(cOut[1] === 'customer-outputs' ? 'customer_grn_output' : 'delivery_output')) return deny();
    const o = state.outputs[cOut[2]];
    return o ? { status: 200, body: o } : { status: 404, body: { title: 'NotFound', status: 404 } };
  }

  const ro = sub.match(/^\/release-orders\/([^/]+)$/);
  if (ro && method === 'GET' && state.releases[ro[1]]) return { status: 200, body: state.releases[ro[1]] };
  const vv = sub.match(/^\/release-orders\/([^/]+)\/vendor-view$/);
  if (vv && method === 'GET') {
    if (!W('outbound_view')) return deny();
    const doc = state.releases[vv[1]] as { header: Rec; lines: Rec[] } | undefined;
    if (!doc) return { status: 404, body: { title: 'NotFound', status: 404 } };
    const h = doc.header;
    return {
      status: 200,
      body: {
        releaseOrderId: h.id,
        releaseNumber: h.releaseNumber,
        customerId: h.customerId,
        warehouseId: h.warehouseId,
        operatorVendorId: h.operatorVendorId ?? null,
        deliveryDestination: h.deliveryDestination ?? null,
        recipientName: h.recipientName ?? null,
        deliveryInstructions: 'Gate 3, forklift needed',
        plannedReleaseDateUtc: h.plannedReleaseDateUtc ?? null,
        status: h.status,
        lines: doc.lines.map((l) => ({
          lineNumber: l.lineNumber,
          customerSku: l.customerSku,
          batchLot: l.batchLot ?? null,
          expiryDate: null,
          serialNumber: null,
          warehouseLocationId: null,
          approvedReleaseQuantity: l.approvedReleaseQuantity,
          baseUomCode: l.baseUomCode,
          requiredEvidence: 'Signed delivery note',
        })),
      },
    };
  }

  // Capacity & billing tab reads (empty registers keep the screen quiet).
  if (
    method === 'GET' &&
    [
      '/capacity/utilization',
      '/capacity',
      '/occupancy/history',
      '/handling-billing/usage',
      '/measurement-rules',
    ].includes(sub)
  )
    return { status: 200, body: [] };
  if (sub === '/occupancy/reconstruct' && method === 'POST') {
    if (!W('usage_view')) return deny();
    const b = body();
    state.writes.push({ path, body: b });
    return {
      status: 200,
      body: {
        warehouseId: b.warehouseId,
        customerId: b.customerId ?? null,
        fromDate: b.fromDate,
        toDate: b.toDate,
        measurementDimension: b.measurementDimension,
        measurementRuleVersionId: null,
        dailyPoints: [
          {
            businessDate: String(b.fromDate),
            warehouseId: b.warehouseId,
            customerId: 'cust-1',
            measurementDimension: b.measurementDimension,
            uomCode: 'PLT',
            openingPhysical: 10,
            increase: 4,
            decrease: 2,
            closingPhysical: 12,
            billableUsage: 12,
            heldUsage: 0,
            damagedUsage: 1,
            sourceMovementIds: ['mv-1', 'mv-2'],
          },
        ],
        segments: [{ id: 'seg-1' }, { id: 'seg-2' }],
        limitations: ['Movements before 2026-12-01 were imported without locations.'],
      },
    };
  }
  return undefined;
}
