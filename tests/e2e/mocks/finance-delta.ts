import type { Request } from '@playwright/test';

/**
 * DELTA-1221 finance (BE-006, 002-adjacent lookups, 058, 155–159, 164): mock handlers served only when a
 * test seeds `state.financeDelta`. Shapes follow openapi-v1.json (backend 5d7d4cf). Fake data only.
 */
type Rec = Record<string, unknown>;
export interface FinanceDeltaState {
  customer: Rec;
  projects: Rec[];
  banks: Rec[];
  /** Unmasked remittance details per bank id (served only by GET …/{id}/remittance). */
  remittance: Record<string, Rec>;
  creditNotes: Rec[];
  sessions: Rec[];
  statements: Rec[];
  statementLines: Rec[];
  /** Calls seen (method + path + query) for assertions. */
  calls: string[];
  /** Request bodies of writes. */
  bodies: { path: string; body: Rec }[];
  /** The signed-in user prepared these credit notes (approve answers 409 SegregationOfDuties). */
  me: string;
}

export interface FinanceDeltaHost {
  financeDelta?: FinanceDeltaState;
}

type Out = { status: number; body: unknown } | undefined;
const problem = (status: number, title: string, detail: string): Out => ({
  status,
  body: { type: 'about:blank', title, status, detail },
});

export function handleFinanceDelta(state: FinanceDeltaHost, req: Request, url: URL, method: string): Out {
  const fd = state.financeDelta;
  if (!fd) return undefined;
  const path = url.pathname;
  const body = (): Rec => {
    const b = (method === 'GET' ? {} : (req.postDataJSON() ?? {})) as Rec;
    if (method !== 'GET') fd.bodies.push({ path, body: b });
    return b;
  };
  const seen = () => fd.calls.push(`${method} ${path}${url.search}`);

  // Customer with contacts, projects of a customer.
  if (method === 'GET' && path === `/api/v1/master/customers/${String(fd.customer.id)}`) {
    seen();
    return { status: 200, body: fd.customer };
  }
  if (method === 'GET' && path === '/api/v1/commercial/projects') {
    seen();
    const cid = url.searchParams.get('customerId');
    const items = fd.projects.filter((p) => !cid || p.customerId === cid);
    return { status: 200, body: { items, totalCount: items.length, page: 1, pageSize: 100 } };
  }

  // Company bank accounts: masked list; privileged remittance read / update.
  if (method === 'GET' && path === '/api/v1/accounts/company-bank-accounts') {
    seen();
    return { status: 200, body: fd.banks };
  }
  const rem = path.match(/^\/api\/v1\/accounts\/company-bank-accounts\/([^/]+)\/remittance$/);
  if (rem) {
    seen();
    const id = rem[1] ?? '';
    const full = fd.remittance[id];
    const bank = fd.banks.find((b) => b.id === id);
    if (!full || !bank) return problem(404, 'NotFound', 'Not found.');
    if (method === 'GET') return { status: 200, body: { ...bank, ...full } };
    const b = body();
    if (b.concurrencyStamp !== full.concurrencyStamp)
      return problem(409, 'Concurrency Conflict', 'Modified concurrently.');
    Object.assign(full, b, { concurrencyStamp: `${String(full.concurrencyStamp)}+` });
    Object.assign(bank, {
      isRemittanceApproved: b.isRemittanceApproved,
      isDefaultRemittance: b.isDefaultRemittance,
      branchId: b.branchId,
    });
    return { status: 200, body: { ...bank, ...full } };
  }

  // Sales invoice from a billing preparation.
  if (method === 'POST' && path === '/api/v1/accounts/sales-invoices/from-billing') {
    seen();
    body();
    return { status: 200, body: { document: { id: 'si-from-billing' }, lines: [] } };
  }

  // Customer credit notes.
  if (method === 'POST' && path === '/api/v1/accounts/customer-credit-notes') {
    seen();
    const b = body();
    const n = fd.creditNotes.length + 1;
    const lines = ((b.lines as Rec[] | undefined) ?? []).map((l, i) => {
      const net = Number(l.quantity) * Number(l.unitRate);
      return {
        ...l,
        id: `cnl-${i + 1}`,
        lineNumber: i + 1,
        netAmount: net,
        taxAmount: net * 0.05,
        grossAmount: net * 1.05,
      };
    });
    const net = lines.reduce((a, l) => a + l.netAmount, 0);
    const doc = {
      id: `cn-${n}`,
      documentType: 'CustomerCreditNote',
      draftReference: `DRF-CCN-${n}`,
      internalDocumentNumber: null,
      customerId: 'cust-1',
      originalDocumentId: b.originalSalesInvoiceId,
      customerCreditDisposition: b.dispositionType,
      directExpenseReason: b.reason,
      accountingDate: b.accountingDate,
      dateOfSupply: b.creditDate,
      transactionCurrencyCode: 'AED',
      documentStatus: 'Draft',
      approvalStatus: 'Pending',
      postingStatus: 'NotPosted',
      netAmount: net,
      taxAmount: net * 0.05,
      grossAmount: net * 1.05,
      concurrencyStamp: 'cn-s1',
      createdByUserId: fd.me,
      createdAtUtc: '2026-12-21T08:00:00Z',
    };
    const rec = {
      document: doc,
      lines,
      disposition: {
        dispositionType: b.dispositionType,
        reason: b.reason,
        restoreSourceCapacity: b.restoreSourceCapacity,
      },
      taxFacts: [],
      originalOpenItem: null,
      excessCreditBalance: null,
    };
    fd.creditNotes.push(rec);
    return { status: 200, body: rec };
  }
  const cn = path.match(/^\/api\/v1\/accounts\/customer-credit-notes\/([^/]+)(?:\/(submit|approve|post))?$/);
  if (cn) {
    seen();
    const rec = fd.creditNotes.find((r) => (r.document as Rec).id === cn[1]);
    if (!rec) return problem(404, 'NotFound', 'Not found.');
    const doc = rec.document as Rec;
    if (method === 'GET') return { status: 200, body: rec };
    const act = cn[2];
    if (act === 'post') return problem(500, 'Must never be called (FIN-001)', 'FIN-001');
    const b = body();
    if (b.concurrencyStamp !== doc.concurrencyStamp) return problem(409, 'Concurrency Conflict', 'Stale.');
    if (act === 'approve' && doc.createdByUserId === fd.me)
      return problem(409, 'SegregationOfDuties', 'SegregationOfDuties: Creator or submitter cannot approve.');
    doc.documentStatus = act === 'submit' ? 'Submitted' : 'Approved';
    doc.approvalStatus = act === 'submit' ? 'PendingApproval' : 'Approved';
    doc.concurrencyStamp = `${String(doc.concurrencyStamp)}+`;
    return { status: 200, body: rec };
  }

  // Bank reconciliation lists (BE-058).
  const br = path.match(/^\/api\/v1\/accounts\/bank-reconciliation\/(.+)$/);
  if (br) {
    const rest = br[1] ?? '';
    const page = (rows: Rec[]) => ({ items: rows, totalCount: rows.length, page: 1, pageSize: 50 });
    const bank = url.searchParams.get('companyBankAccountId');
    const status = url.searchParams.get('status');
    if (method === 'GET' && rest === 'sessions') {
      seen();
      return {
        status: 200,
        body: page(
          fd.sessions.filter(
            (s) => (!bank || s.companyBankAccountId === bank) && (!status || s.status === status),
          ),
        ),
      };
    }
    const resume = rest.match(/^sessions\/([^/]+)\/resume$/);
    if (method === 'POST' && resume) {
      seen();
      body();
      const s = fd.sessions.find((x) => x.id === resume[1]);
      if (!s) return problem(404, 'NotFound', 'Not found.');
      if (s.status === 'Closed' || s.status === 'Approved')
        return problem(
          409,
          'Conflict',
          `BankReconciliationSession '${String(s.sessionNumber)}' must be reopened before resuming.`,
        );
      if (s.status === 'Draft') s.status = 'InProgress';
      return {
        status: 200,
        body: { session: s, unmatchedStatementLines: [], activeMatches: [], suggestions: [] },
      };
    }
    const one = rest.match(/^sessions\/([^/]+)$/);
    if (method === 'GET' && one) {
      seen();
      const s = fd.sessions.find((x) => x.id === one[1]);
      return s
        ? {
            status: 200,
            body: { session: s, unmatchedStatementLines: [], activeMatches: [], suggestions: [] },
          }
        : problem(404, 'NotFound', 'Not found.');
    }
    if (method === 'GET' && rest === 'statements') {
      seen();
      return {
        status: 200,
        body: {
          ...page(fd.statements.filter((s) => !bank || s.companyBankAccountId === bank)),
          pageSize: 10,
        },
      };
    }
    const st = rest.match(/^statements\/([^/]+)$/);
    if (method === 'GET' && st && st[1] !== 'import') {
      seen();
      const s = fd.statements.find((x) => x.id === st[1]);
      return s
        ? {
            status: 200,
            body: { import: s, lines: fd.statementLines.filter((l) => l.statementImportId === s.id) },
          }
        : problem(404, 'NotFound', 'Not found.');
    }
    if (method === 'GET' && rest === 'statement-lines') {
      seen();
      return { status: 200, body: page(fd.statementLines) };
    }
  }
  return undefined;
}
