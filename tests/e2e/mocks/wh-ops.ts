import type { Request } from '@playwright/test';

/**
 * Test harness only (DELTA-1221 warehouse operations): simulates the BE-045/047/178/179/180/182/183/185
 * and BE-042 endpoints of backend 5d7d4cf. Served only when `state.whOps` is seeded; returns undefined for
 * any other request so the shared mock answers it. Never used by the app.
 */
type Rec = Record<string, unknown>;

export interface WhOpsMock {
  /** BE-045 lists keyed by kind (grns, release-orders, dispatches, pods, returns, transfers, stock-counts, stock-adjustments). */
  docs: Record<string, Rec[]>;
  /** Query strings seen on list endpoints. */
  queries: string[];
  categories: { inboundCategories: Rec[]; outboundCategories: Rec[] };
  /** BE-178 exceptions per GRN id. */
  exceptions: Record<string, Rec[]>;
  mappings: Rec[];
  /** Idempotency keys already used for POST …/exceptions, with the payload they carried. */
  exceptionBatches: Record<string, string>;
  generateCalls: number;
  damage: Rec;
  period: Rec[];
  runs: Rec[];
  runLines: Record<string, Rec[]>;
  /** BE-185 calculations; `persistRun: false` requests are counted in previews and never stored. */
  previews: number;
  calcs: Rec[];
  reviews: Rec[];
  jobContext?: Rec;
  /** Customer projects (GET /commercial/projects?customerId=…) for the multi-site form. */
  projects: Rec[];
  /** Writes seen (path + body), for assertions. */
  writes: { path: string; body: unknown }[];
}

export interface WhOpsReply {
  status: number;
  body?: unknown;
  /** Raw (non-JSON) body for downloads. */
  raw?: { contentType: string; body: string; fileName: string };
}

const WH = '/api/v1/operations/warehouse';
const deny = (): WhOpsReply => ({
  status: 403,
  body: { title: 'Forbidden', status: 403, detail: 'Access denied.' },
});

export function handleWhOps(
  state: WhOpsMock | undefined,
  req: Request,
  url: URL,
  method: string,
  permissions: string[],
  portalPermissions: string[] = [],
): WhOpsReply | undefined {
  if (!state) return undefined;
  const path = url.pathname;
  const W = (p: string) => permissions.includes(`operations.warehouse.${p}`);
  const body = () => (req.postDataJSON() ?? {}) as Rec;

  // BE-042 job warehouse context
  const jc = path.match(/^\/api\/v1\/operations\/jobs\/([^/]+)\/warehouse-context$/);
  if (jc && method === 'GET' && state.jobContext) return { status: 200, body: state.jobContext };

  if (path === '/api/v1/commercial/projects' && method === 'GET' && state.projects.length) {
    const cid = url.searchParams.get('customerId');
    const items = state.projects.filter((p) => !cid || p.customerId === cid);
    return { status: 200, body: { items, totalCount: items.length, page: 1, pageSize: 100 } };
  }

  // Customer portal (BE-179, BE-183)
  if (path === '/api/v1/portal/customer/warehouse/period-statement') {
    if (!portalPermissions.includes('portal.customer.warehouse.view')) return deny();
    return { status: 200, body: state.period };
  }
  if (path === '/api/v1/portal/customer/warehouse/period-statement/export') {
    if (!portalPermissions.includes('portal.customer.warehouse.view')) return deny();
    return {
      status: 200,
      raw: { contentType: 'text/csv', body: 'SKU,Closing\nSKU-100,40\n', fileName: 'stock-statement.csv' },
    };
  }
  if (path === '/api/v1/portal/customer/warehouse/damage-report') {
    if (!portalPermissions.includes('portal.customer.warehouse.view')) return deny();
    return { status: 200, body: state.damage };
  }

  if (!path.startsWith(WH)) return undefined;
  const sub = path.slice(WH.length);

  // BE-045 lists
  const list = sub.match(
    /^\/(grns|release-orders|dispatches|pods|returns|transfers|stock-counts|stock-adjustments)$/,
  );
  if (list && method === 'GET') {
    const kind = list[1]!;
    const perm =
      kind === 'grns'
        ? 'grn_view'
        : ['stock-counts', 'stock-adjustments'].includes(kind)
          ? 'stock_inquiry'
          : 'outbound_view';
    if (!W(perm)) return deny();
    state.queries.push(`${kind}${url.search}`);
    const p = url.searchParams;
    const num = (p.get('documentNumber') ?? '').toLowerCase();
    const st = p.get('status');
    const wid = p.get('warehouseId');
    const items = (state.docs[kind] ?? []).filter(
      (r) =>
        (!num ||
          Object.entries(r).some(
            ([k, v]) => k.endsWith('Number') && String(v).toLowerCase().includes(num),
          )) &&
        (!st || Object.entries(r).some(([k, v]) => /status$/i.test(k) && v === st)) &&
        (!wid || Object.entries(r).some(([k, v]) => /warehouseId$/i.test(k) && v === wid)),
    );
    const page = Number(p.get('page') ?? 1);
    const size = Number(p.get('pageSize') ?? 25);
    return {
      status: 200,
      body: {
        items: items.slice((page - 1) * size, page * size),
        totalCount: items.length,
        page,
        pageSize: size,
      },
    };
  }

  if (sub === '/discrepancy-categories' && method === 'GET')
    return W('grn_view') ? { status: 200, body: state.categories } : deny();

  // BE-178 mappings
  if (sub === '/masters/receiving-exception-mappings') {
    if (method === 'GET') return W('inbound_view') ? { status: 200, body: state.mappings } : deny();
    if (method === 'PUT') {
      if (!W('master_manage')) return deny();
      const b = body();
      state.writes.push({ path, body: b });
      const i = state.mappings.findIndex(
        (m) =>
          m.exceptionType === b.exceptionType &&
          (m.customerId ?? null) === (b.customerId ?? null) &&
          (m.warehouseId ?? null) === (b.warehouseId ?? null),
      );
      const rec = {
        ...(i >= 0 ? state.mappings[i] : { id: `map-${state.mappings.length + 1}` }),
        ...b,
        concurrencyStamp: `m${Date.now()}`,
      };
      if (i >= 0) state.mappings[i] = rec;
      else state.mappings.push(rec);
      return { status: 200, body: rec };
    }
  }

  // BE-178 GRN exceptions
  const ex = sub.match(/^\/grns\/([^/]+)\/exceptions$/);
  if (ex) {
    const grnId = ex[1]!;
    const list = (state.exceptions[grnId] ??= []);
    if (method === 'GET') return W('inbound_view') ? { status: 200, body: list } : deny();
    if (method === 'POST') {
      if (!W('inbound_receive')) return deny();
      const b = body();
      state.writes.push({ path, body: b });
      const key = String(b.idempotencyKey ?? '');
      const payload = JSON.stringify(b.exceptions);
      if (key && state.exceptionBatches[key] !== undefined) {
        if (state.exceptionBatches[key] !== payload)
          return {
            status: 409,
            body: {
              title: 'Conflict',
              status: 409,
              detail: 'IdempotencyKeyReused: the same key was sent with a different payload.',
            },
          };
        return { status: 200, body: list.filter((x) => x.batchKey === key) };
      }
      if (key) state.exceptionBatches[key] = payload;
      const created = (b.exceptions as Rec[]).map((e, i) => {
        const mapped = state.mappings.find(
          (m) => m.exceptionType === e.exceptionType && m.isActive !== false,
        );
        return {
          id: `ex-${grnId}-${list.length + i + 1}`,
          grnId,
          grnLineId: e.grnLineId,
          customerId: 'cust-1',
          warehouseId: 'wh-1',
          exceptionType: e.exceptionType,
          quantity: e.quantity,
          uomCode: e.uomCode ?? 'PLT',
          reason: e.reason,
          attachmentId: null,
          serviceMappingId: mapped?.id ?? null,
          mappedServiceId: mapped?.serviceId ?? null,
          linkedJobId: null,
          linkedJobServiceLineId: null,
          linkedBillableChargeId: null,
          billingEligibilityStatus: mapped ? 'Pending' : 'UnmappedService',
          billingStatusDetail: mapped ? null : 'No active service mapping for this exception type.',
          unitRate: mapped ? 25 : null,
          currencyCode: mapped ? 'AED' : null,
          estimatedChargeAmount: mapped ? 25 * Number(e.quantity) : null,
          clientEventKey: e.clientEventKey,
          batchKey: key,
          createdAtUtc: '2026-12-21T08:00:00Z',
        };
      });
      list.push(...created);
      return { status: 200, body: created };
    }
  }
  const gen = sub.match(/^\/grns\/([^/]+)\/exceptions\/([^/]+)\/generate-billable-service$/);
  if (gen && method === 'POST') {
    if (!W('inbound_receive')) return deny();
    state.generateCalls++;
    state.writes.push({ path, body: null });
    const e = (state.exceptions[gen[1]!] ?? []).find((x) => x.id === gen[2]);
    if (!e) return { status: 404, body: { title: 'Not found', status: 404 } };
    if (e.billingEligibilityStatus === 'Pending') {
      e.billingEligibilityStatus = 'LinkedToJobService';
      e.linkedJobId = 'job-1';
      e.linkedJobServiceLineId = 'jsl-1';
      e.linkedBillableChargeId = 'chg-1';
    }
    return { status: 200, body: e };
  }

  // BE-179
  if (sub === '/reports/monthly-damage' && method === 'GET') {
    if (!W('inbound_view')) return deny();
    state.queries.push(`monthly-damage${url.search}`);
    return { status: 200, body: state.damage };
  }

  // BE-183
  if (sub === '/stock/period-statement' && method === 'GET') {
    if (!W('stock_inquiry')) return deny();
    state.queries.push(`period-statement${url.search}`);
    return { status: 200, body: state.period };
  }
  if (sub === '/stock/period-statement/export' && method === 'GET') {
    if (!W('stock_inquiry')) return deny();
    state.queries.push(`period-export${url.search}`);
    return {
      status: 200,
      raw: {
        contentType: 'text/csv',
        body: 'SKU,Opening,Closing\nSKU-100,10,40\n',
        fileName: 'stock-statement.csv',
      },
    };
  }

  // BE-182
  if (sub === '/stock-reconciliations' && method === 'GET')
    return W('stock_inquiry') ? { status: 200, body: state.runs } : deny();
  if (sub === '/stock-reconciliations/three-way' && method === 'POST') {
    if (!W('stock_inquiry')) return deny();
    const b = body();
    state.writes.push({ path, body: b });
    const run = { ...state.runs[0], id: 'run-3w', reconciliationNumber: 'REC-3W-1', partyType: 'ThreeWay' };
    state.runs.push(run);
    state.runLines['run-3w'] = state.runLines[String(state.runs[0]?.id)] ?? [];
    return { status: 200, body: { header: run, lines: state.runLines['run-3w'] } };
  }
  const cnt = sub.match(/^\/stock-reconciliations\/([^/]+)\/create-stock-count$/);
  if (cnt && method === 'POST') {
    if (!W('stock_count')) return deny();
    state.writes.push({ path, body: body() });
    const run = state.runs.find((r) => r.id === cnt[1]);
    if (run) run.linkedStockCountId = 'count-77';
    return {
      status: 200,
      body: { header: { id: 'count-77', countNumber: 'CNT-77', status: 'InProgress' }, lines: [] },
    };
  }
  const rd = sub.match(/^\/stock-reconciliations\/([^/]+)$/);
  if (rd && method === 'GET') {
    if (!W('stock_inquiry')) return deny();
    const run = state.runs.find((r) => r.id === rd[1]);
    return run
      ? { status: 200, body: { header: run, lines: state.runLines[rd[1]!] ?? [] } }
      : { status: 404, body: { title: 'Not found', status: 404 } };
  }

  // BE-185
  if (sub === '/storage-billing/calculate-multi-site' && method === 'POST') {
    if (!W('storage_calculate')) return deny();
    const b = body();
    state.writes.push({ path, body: b });
    const sites = (b.sites as Rec[]).map((s, i) => {
      const net = [100, 200, 225, 150][i] ?? 50;
      return {
        warehouseId: s.warehouseId,
        warehouseCode: `WH${i + 1}`,
        warehouseName: `Site ${String.fromCharCode(65 + i)}`,
        measurementSource: s.measurementSource,
        uomCode: 'PLT',
        openingQuantity: 0,
        inboundQuantity: 0,
        outboundQuantity: 0,
        transferQuantity: 0,
        adjustmentQuantity: 0,
        closingQuantity: 0,
        grossUsage: net,
        excludedUsage: 0,
        freeUsage: 0,
        netBillableUsage: net,
        currencyCode: 'AED',
        netAmount: net,
        vatRatePercentage: 5,
        vatAmount: Math.round(net * 5) / 100,
        grossAmount: net + Math.round(net * 5) / 100,
        rateSourceIds: [],
      };
    });
    const net = sites.reduce((a, s) => a + s.netAmount, 0);
    const vat = Math.round(net * 5) / 100;
    const run = {
      id: b.persistRun ? `calc-${state.calcs.length + 1}` : '00000000-0000-0000-0000-000000000000',
      customerId: b.customerId,
      customerProjectId: b.customerProjectId,
      periodStart: b.periodStart,
      periodEnd: b.periodEnd,
      presentationMode: b.presentationMode,
      calculationMode: 'MultiSite',
      grossUsage: net,
      excludedUsage: 0,
      freeUsage: 0,
      netBillableUsage: 675,
      uomCode: 'PLT',
      currencyCode: 'AED',
      fixedChargeAmount: 0,
      variableChargeAmount: net,
      minimumAdjustmentAmount: 0,
      totalCalculatedAmount: net,
      vatRatePercentage: 5,
      vatAmount: vat,
      grossCalculatedAmount: net + vat,
      calculationFingerprint: 'fp-1',
      readinessStatus: 'Ready',
      status: 'Preview',
      concurrencyStamp: 'cs-1',
    };
    const calc = {
      run,
      segments: [],
      warnings: [],
      unresolvedPolicies: [],
      dailyDetails: [],
      siteSummaries: sites,
    };
    if (b.persistRun) state.calcs.push(calc);
    else state.previews++;
    return { status: 200, body: calc };
  }
  const rv = sub.match(/^\/storage-billing\/calculations\/([^/]+)\/review$/);
  if (rv && method === 'POST') {
    if (!W('period_review')) return deny();
    const b = body();
    state.reviews.push(b);
    const calc = state.calcs.find((c) => (c.run as Rec).id === rv[1]);
    if (!calc) return { status: 404, body: { title: 'Not found', status: 404 } };
    const run = calc.run as Rec;
    if (b.expectedCalculationFingerprint !== run.calculationFingerprint)
      return { status: 409, body: { title: 'Conflict', status: 409, detail: 'StaleCalculation' } };
    run.status =
      b.action === 'Confirm' ? 'Confirmed' : b.action === 'Reject' ? 'Rejected' : 'CorrectionRequested';
    const charges =
      b.action === 'Confirm'
        ? (calc.siteSummaries as Rec[]).map((s, i) => ({ id: `chg-${i + 1}`, eligibleAmount: s.netAmount }))
        : [];
    return {
      status: 200,
      body: { calculation: calc, confirmedCharge: charges[0] ?? null, confirmedCharges: charges },
    };
  }
  const an = sub.match(/^\/storage-billing\/calculations\/([^/]+)\/annexure$/);
  if (an && method === 'GET') {
    const calc = state.calcs.find((c) => (c.run as Rec).id === an[1]);
    if (!calc) return { status: 404, body: { title: 'Not found', status: 404 } };
    const run = calc.run as Rec;
    return {
      status: 200,
      body: {
        calculationRunId: run.id,
        periodStart: run.periodStart,
        periodEnd: run.periodEnd,
        currencyCode: 'AED',
        totalNetAmount: run.totalCalculatedAmount,
        vatRatePercentage: 5,
        totalVatAmount: run.vatAmount,
        totalGrossAmount: run.grossCalculatedAmount,
        siteSummaries: calc.siteSummaries,
        dailyDetails: [],
        segments: [],
        linkedCharges: [],
      },
    };
  }
  return undefined;
}

/** A fresh mock with the given parts filled in. */
export function whOpsMock(init: Partial<WhOpsMock> = {}): WhOpsMock {
  return {
    docs: {},
    queries: [],
    categories: { inboundCategories: [], outboundCategories: [] },
    exceptions: {},
    mappings: [],
    exceptionBatches: {},
    generateCalls: 0,
    damage: { year: 2026, month: 12, summaryByType: [], receiptDetails: [] },
    period: [],
    runs: [],
    runLines: {},
    previews: 0,
    calcs: [],
    reviews: [],
    writes: [],
    projects: [],
    ...init,
  };
}
