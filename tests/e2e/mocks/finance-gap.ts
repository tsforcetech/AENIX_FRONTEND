import type { Request } from '@playwright/test';

/**
 * GAP-B finance: read-only settlement reports, revenue recognition lists, tax facts, pro-forma create / read and
 * the status-only cheque steps. Served only when a test seeds `state.financeGap`. Shapes follow the published
 * OpenAPI (1.0.0-p12-002). Fake data only. Posting routes answer 500 so a stray call fails the test (FIN-001).
 */
type Rec = Record<string, unknown>;
export interface FinanceGapState {
  /** Fixed GET answers keyed by the path after /api/v1/accounts/. */
  reports: Record<string, unknown>;
  receivedCheques: Rec[];
  issuedCheques: Rec[];
  proFormas: { header: Rec; lines: Rec[] }[];
  /** Calls seen (method + path + query). */
  calls: string[];
  bodies: { path: string; body: Rec }[];
}
export interface FinanceGapHost {
  financeGap?: FinanceGapState;
}

type Out = { status: number; body: unknown } | undefined;
const problem = (status: number, title: string, detail: string): Out => ({
  status,
  body: { type: 'about:blank', title, status, detail },
});

const POSTING = /\/(clear|bounce|replace|cancel|convert|recognize|earn)$/;

export function handleFinanceGap(state: FinanceGapHost, req: Request, url: URL, method: string): Out {
  const g = state.financeGap;
  if (!g) return undefined;
  const path = url.pathname;
  if (!path.startsWith('/api/v1/accounts/')) return undefined;
  const rp = path.slice('/api/v1/accounts/'.length);
  const seen = () => g.calls.push(`${method} ${path}${url.search}`);
  const body = (): Rec => {
    const b = (req.postDataJSON() ?? {}) as Rec;
    g.bodies.push({ path, body: b });
    return b;
  };

  if (
    POSTING.test(path) &&
    /^(received-cheques|issued-cheques|pro-forma|revenue-recognition)\//.test(rp) &&
    method !== 'GET'
  ) {
    seen();
    return problem(500, 'Must never be called (FIN-001)', 'FIN-001');
  }

  if (method === 'GET' && rp in g.reports) {
    seen();
    return { status: 200, body: g.reports[rp] };
  }

  // Pro-forma.
  if (rp === 'pro-forma' && method === 'POST') {
    seen();
    const b = body();
    const lines = ((b.lines as Rec[]) ?? []).map((l, i) => {
      const net = Number(l.quantity) * Number(l.unitRate) - Number(l.discountAmount ?? 0);
      const tax = Math.round(net * 5) / 100;
      return {
        id: `pfl-${i + 1}`,
        lineNumber: i + 1,
        description: l.description,
        quantity: l.quantity,
        uomCode: l.uomCode,
        unitRate: l.unitRate,
        discountAmount: l.discountAmount ?? 0,
        documentDiscountAmount: 0,
        netAmount: net,
        estimatedTaxAmount: tax,
        grossAmount: net + tax,
      };
    });
    const n = g.proFormas.length + 1;
    const net = lines.reduce((s, l) => s + l.netAmount, 0);
    const tax = lines.reduce((s, l) => s + l.estimatedTaxAmount, 0);
    const rec = {
      header: {
        id: `pf-${n}`,
        proFormaNumber: `PF-${String(n).padStart(4, '0')}`,
        customerId: b.customerId,
        billToCustomerId: b.billToCustomerId ?? null,
        currencyCode: b.currencyCode,
        paymentTermsSnapshot: null,
        issueDate: b.issueDate,
        validUntilDate: b.validUntilDate ?? null,
        netAmount: net,
        estimatedTaxAmount: tax,
        grossAmount: net + tax,
        status: 'Issued',
        convertedSalesInvoiceId: null,
        sourceEvidenceRef: b.sourceEvidenceRef ?? null,
        notes: b.notes ?? null,
        concurrencyStamp: 'pf-s',
        createdAtUtc: '2026-12-25T08:00:00Z',
      },
      lines,
    };
    g.proFormas.push(rec);
    return { status: 200, body: rec };
  }
  const pf = rp.match(/^pro-forma\/([^/]+)$/);
  if (pf && method === 'GET') {
    seen();
    const x = g.proFormas.find((p) => p.header.id === pf[1]);
    return x ? { status: 200, body: x } : problem(404, 'NotFound', 'Pro-forma not found.');
  }

  // Cheques: detail and the status-only steps.
  const ch = rp.match(/^(received-cheques|issued-cheques)\/([^/]+)(?:\/(custody|present|handover))?$/);
  if (ch) {
    const [, kind, id, step] = ch;
    const rows = kind === 'received-cheques' ? g.receivedCheques : g.issuedCheques;
    const x = rows.find((r) => r.id === id);
    if (!x) return problem(404, 'NotFound', 'Cheque not found.');
    const events = (x.events ??= []) as Rec[];
    const out = () => ({ status: 200, body: { instrument: x, events } });
    if (method === 'GET' && !step) {
      seen();
      return out();
    }
    if (method !== 'POST' || !step) return undefined;
    seen();
    const b = body();
    if (b.concurrencyStamp !== x.concurrencyStamp)
      return problem(409, 'Concurrency Conflict', 'Cheque was modified concurrently.');
    const from = kind === 'received-cheques' ? ['Received', 'Held'] : ['Issued', 'HandedOver'];
    if (!from.includes(String(x.status)))
      return problem(409, 'Conflict', `InvalidChequeState: cheque is '${String(x.status)}'.`);
    const ev = (eventType: string, eventDate: unknown, extra: Rec = {}) =>
      events.push({
        id: `ev-${events.length + 1}`,
        eventType,
        eventDate,
        createdAtUtc: '2026-12-25T09:00:00Z',
        ...extra,
      });
    if (kind === 'received-cheques' && step === 'custody') {
      if (!b.custodyLocation) return problem(400, 'Validation Error', 'CustodyLocation is required.');
      Object.assign(x, { status: 'Held', custodyLocation: b.custodyLocation });
      ev('CustodyTransfer', '2026-12-25', { custodyLocation: b.custodyLocation, notes: b.notes ?? null });
    } else if (kind === 'received-cheques' && step === 'present') {
      if (!b.depositReference || !b.depositBankAccountId || !b.presentationDate)
        return problem(400, 'Validation Error', 'DepositReference is required.');
      Object.assign(x, { status: 'Presented', depositBankAccountId: b.depositBankAccountId });
      ev('Presented', b.presentationDate, { bankReference: b.depositReference });
    } else if (kind === 'issued-cheques' && step === 'handover') {
      Object.assign(x, {
        status: b.isSupplierHandover ? 'HandedOver' : x.status,
        handoverDate: b.isSupplierHandover ? b.eventDate : x.handoverDate,
        custodyLocation: b.custodyLocation ?? x.custodyLocation,
      });
      ev(b.isSupplierHandover ? 'HandedOver' : 'CustodyTransfer', b.eventDate, { notes: b.notes ?? null });
    } else if (kind === 'issued-cheques' && step === 'present') {
      Object.assign(x, { status: 'Presented' });
      ev('Presented', b.presentationDate, { bankReference: b.presentationReference ?? null });
    } else return problem(404, 'NotFound', 'Unknown step.');
    x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
    return out();
  }
  return undefined;
}
