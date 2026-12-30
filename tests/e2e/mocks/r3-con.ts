import type { Request } from '@playwright/test';

/**
 * Test harness only (R3-CON, AENIX main 38d52f3): the pro-forma register (C3), stored GRN/POD output history
 * (C4) and the vendor portal warehouse list, warehouse-filtered jobs and GRN upload (C5). Served only when a spec
 * seeds `state.r3con`; returns undefined for anything else so the shared mock answers it. Never used by the
 * app. Every name and number is fake.
 */
type Rec = Record<string, unknown>;

export interface R3ConMock {
  /** ProFormaListItemDto rows; the detail answer is built from the row. */
  proFormas: Rec[];
  /** Warehouse documents served by id (`grns/<id>`, `pods/<id>` → { header, lines, ... }). */
  docs: Record<string, Rec>;
  /** Output summaries by source (`grns/<id>` or `pods/<id>`). */
  outputs: Record<string, Rec[]>;
  /** Saved output records by id (customer-outputs and delivery-outputs read-back). */
  saved: Record<string, Rec>;
  warehouses: Rec[];
  /** GRN-eligible jobs per warehouse id (GET /portal/vendor/jobs?warehouseId=). */
  jobsByWarehouse: Record<string, Rec[]>;
  /** Warehouses whose upload requires a job (AssignedJob only). */
  jobOnly: string[];
  /** Fail the next N GRN uploads with a network abort (retry checks). */
  failNextUploads: number;
  /** Idempotency keys already stored → submission. */
  submissions: Record<string, Rec>;
  reads: string[];
  writes: { path: string; body: Rec }[];
}

export interface R3ConReply {
  status: number;
  body?: unknown;
  /** Drop the connection instead of answering. */
  abort?: boolean;
}

export function r3conMock(init: Partial<R3ConMock> = {}): R3ConMock {
  return {
    proFormas: [],
    docs: {},
    outputs: {},
    saved: {},
    warehouses: [],
    jobsByWarehouse: {},
    jobOnly: [],
    failNextUploads: 0,
    submissions: {},
    reads: [],
    writes: [],
    ...init,
  };
}

const problem = (status: number, title: string, detail: string): R3ConReply => ({
  status,
  body: { type: 'about:blank', title, status, detail },
});

const SORTABLE = ['proFormaNumber', 'issueDate', 'validUntilDate', 'status', 'grossAmount', 'customerName'];

export function handleR3Con(
  s: R3ConMock | undefined,
  req: Request,
  url: URL,
  method: string,
  permissions: string[],
  /** Permissions of the active portal membership (state.portal). */
  portalPermissions: string[] = [],
): R3ConReply | undefined {
  if (!s) return undefined;
  const path = url.pathname;
  const has = (p: string) => permissions.includes(p);
  if (method === 'GET') s.reads.push(`${path}${url.search}`);

  // C3 — GET /api/v1/accounts/pro-forma (+ existing detail by id).
  if (path === '/api/v1/accounts/pro-forma' && method === 'GET') {
    if (!has('finance.sales_invoice.view'))
      return problem(403, 'Forbidden', "Missing required permission 'finance.sales_invoice.view'.");
    const q = (k: string) => url.searchParams.get(k) ?? '';
    let rows = s.proFormas.filter(
      (r) =>
        (!q('customerId') || r.customerId === q('customerId')) &&
        (!q('status') || r.status === q('status')) &&
        (!q('dateFrom') || String(r.issueDate) >= q('dateFrom')) &&
        (!q('dateTo') || String(r.issueDate) <= q('dateTo')) &&
        (!q('search') ||
          [r.proFormaNumber, r.customerCode, r.customerName, r.sourceEvidenceRef].some((v) =>
            String(v ?? '')
              .toLowerCase()
              .includes(q('search').toLowerCase()),
          )),
    );
    const by = SORTABLE.includes(q('sortBy')) ? q('sortBy') : 'issueDate';
    const dir = q('sortDir') === 'asc' ? 1 : -1;
    const val = (r: Rec) => (by === 'grossAmount' ? Number(r[by]) : String(r[by] ?? ''));
    rows = [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return x < y ? -dir : x > y ? dir : String(a.id).localeCompare(String(b.id));
    });
    const page = Math.max(1, Number(q('page') || 1));
    const size = Math.min(200, Math.max(1, Number(q('pageSize') || 50)));
    return {
      status: 200,
      body: {
        items: rows.slice((page - 1) * size, page * size),
        totalCount: rows.length,
        page,
        pageSize: size,
      },
    };
  }
  const pf = path.match(/^\/api\/v1\/accounts\/pro-forma\/([^/]+)$/);
  if (pf && method === 'GET') {
    if (!has('finance.sales_invoice.view')) return problem(403, 'Forbidden', 'Access denied.');
    const r = s.proFormas.find((x) => x.id === pf[1]);
    if (!r) return problem(404, 'NotFound', 'Pro-forma not found.');
    return {
      status: 200,
      body: {
        header: { ...r, paymentTermsSnapshot: null },
        lines: [
          {
            id: `${String(r.id)}-l1`,
            lineNumber: 1,
            description: 'Warehouse handling',
            quantity: 1,
            uomCode: 'JOB',
            unitRate: r.netAmount,
            discountAmount: 0,
            netAmount: r.netAmount,
            estimatedTaxAmount: r.estimatedTaxAmount,
            grossAmount: r.grossAmount,
          },
        ],
      },
    };
  }
  if (/^\/api\/v1\/accounts\/pro-forma\/[^/]+\/convert$/.test(path))
    return problem(500, 'Must never be called (FIN-001)', 'FIN-001');

  // C4 — warehouse documents, output history and the saved copy read-back.
  const WH = '/api/v1/operations/warehouse/';
  if (path.startsWith(WH)) {
    const sub = path.slice(WH.length);
    if (method === 'GET' && s.docs[sub]) return { status: 200, body: s.docs[sub] };
    const list = sub.match(/^(grns|pods)\/([^/]+)\/customer-outputs$/);
    if (list && method === 'GET') {
      const perm = list[1] === 'grns' ? 'customer_grn_output' : 'delivery_output';
      if (!has(`operations.warehouse.${perm}`)) return problem(403, 'Forbidden', 'Access denied.');
      return { status: 200, body: s.outputs[`${list[1]}/${list[2]}`] ?? [] };
    }
    if (/^(grns|pods)\/[^/]+\/customer-output$/.test(sub) && method === 'POST') {
      s.writes.push({ path, body: {} });
      return problem(500, 'Not expected in this test', 'Listing must never generate.');
    }
    const one = sub.match(/^(customer-outputs|delivery-outputs)\/([^/]+)$/);
    if (one && method === 'GET') {
      const perm = one[1] === 'customer-outputs' ? 'customer_grn_output' : 'delivery_output';
      if (!has(`operations.warehouse.${perm}`)) return problem(403, 'Forbidden', 'Access denied.');
      const o = s.saved[one[2]];
      return o ? { status: 200, body: o } : problem(404, 'NotFound', 'Output not found.');
    }
    return undefined;
  }

  // C5 — vendor portal warehouse list, GRN job picker and GRN upload.
  const V = '/api/v1/portal/vendor/';
  if (!path.startsWith(V)) return undefined;
  const sub = path.slice(V.length);
  const pp = (p: string) => portalPermissions.includes(p);
  if (sub === 'warehouse/authorized-warehouses' && method === 'GET') {
    if (!pp('portal.vendor.warehouse.view')) return problem(403, 'Forbidden', 'Access denied.');
    return { status: 200, body: s.warehouses };
  }
  if (sub === 'jobs' && method === 'GET' && url.searchParams.get('warehouseId')) {
    if (!pp('portal.vendor.job.view')) return problem(403, 'Forbidden', 'Access denied.');
    const items = s.jobsByWarehouse[url.searchParams.get('warehouseId') ?? ''] ?? [];
    return { status: 200, body: { items, totalCount: items.length, page: 1, pageSize: 100 } };
  }
  if (sub === 'warehouse/grn-uploads' && method === 'POST') {
    const b = (req.postDataJSON() ?? {}) as Rec;
    s.writes.push({ path, body: b });
    if (!pp('portal.vendor.grn.upload')) return problem(403, 'Forbidden', 'Access denied.');
    const key = String(b.idempotencyKey ?? '');
    if (key && s.submissions[key]) return { status: 201, body: s.submissions[key] };
    if (s.failNextUploads > 0) {
      s.failNextUploads -= 1;
      // The server stored it, but the answer is lost: the retry must reuse the key and get the same record.
      s.submissions[key] = submission(b, Object.keys(s.submissions).length + 1);
      return { status: 0, abort: true };
    }
    const wid = String(b.warehouseId ?? '');
    if (!s.warehouses.some((w) => w.id === wid))
      return problem(
        403,
        'Forbidden',
        `UnauthorizedWarehouseGrn: Vendor is not assigned to warehouse '${wid}' or an eligible job.`,
      );
    if (s.jobOnly.includes(wid) && !b.jobId)
      return problem(
        403,
        'Forbidden',
        `JobIdRequiredForWarehouseGrn: Warehouse '${wid}' is authorized only via assigned jobs; a valid JobId is required.`,
      );
    const sub2 = submission(b, Object.keys(s.submissions).length + 1);
    if (key) s.submissions[key] = sub2;
    return { status: 201, body: sub2 };
  }
  return undefined;
}

function submission(b: Rec, n: number): Rec {
  return {
    id: `5b000000-0000-4000-8000-00000000000${n}`,
    partyType: 'Vendor',
    partyId: 'f0000000-0000-4000-8000-000000000001',
    submissionType: 'VendorGrnUpload',
    sourceEntityType: 'Warehouse',
    sourceEntityId: b.warehouseId,
    sourceVersion: 1,
    status: 'PendingReview',
    submittedAtUtc: '2026-12-30T08:00:00Z',
  };
}
