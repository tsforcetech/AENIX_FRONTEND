import type { Request } from '@playwright/test';

/**
 * Test harness only (DELTA-1221, BE-199/133–142): quotation templates, customer document requirements,
 * quotation duplicate, the structured-proposal PUT (clear flags, masked remittance bank snapshot) and the
 * acceptance signatory. Shapes follow contracts/openapi/openapi-v1.json (backend 5d7d4cf). Served only when
 * `state.proposal` is seeded; anything else falls through to the shared mock.
 */
type Rec = Record<string, unknown>;

export interface ProposalMock {
  /** QuotationTemplateDto rows ({ template, lines }). */
  templates: { template: Rec; lines: Rec[] }[];
  /** PartyDocumentRequirement rows (GET /master/party-document-requirements). */
  docRequirements: Rec[];
}

export interface ProposalMockState {
  proposal?: ProposalMock;
}

interface Host extends ProposalMockState {
  posts: { url: string; body: unknown; csrf: string | null }[];
  masters: Record<string, Rec[]>;
}

export interface MockReply {
  status: number;
  body: unknown;
}

const ok = (body: unknown, status = 200): MockReply => ({ status, body });
const forbidden = (code: string): MockReply => ({
  status: 403,
  body: { title: 'Forbidden', status: 403, detail: `Missing required permission '${code}'.` },
});
const notFound = (): MockReply => ({ status: 404, body: { title: 'NotFound', status: 404 } });
const conflict = (): MockReply => ({
  status: 409,
  body: { title: 'Conflict', status: 409, detail: 'Concurrency conflict.' },
});

/** .NET stores the template JSON columns with PascalCase keys (System.Text.Json defaults). */
const pascal = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(pascal)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v as Rec).map(([k, x]) => [k.charAt(0).toUpperCase() + k.slice(1), pascal(x)]),
        )
      : v;
const stored = (v: unknown) => (v == null ? null : JSON.stringify(pascal(v)));

export function handleProposal(
  state: Host,
  req: Request,
  url: URL,
  method: string,
  permissions: readonly string[],
  csrf: string | null,
): MockReply | undefined {
  const pm = state.proposal;
  if (!pm) return undefined;
  const path = url.pathname;
  const can = (p: string) => permissions.includes(p);
  const body = () => (req.postDataJSON() as Rec | null) ?? {};
  const record = (b: unknown) => state.posts.push({ url: `${path}${url.search}`, body: b, csrf });

  if (path === '/api/v1/master/party-document-requirements' && method === 'GET') {
    if (!can('document.config.view')) return forbidden('document.config.view');
    const t = url.searchParams.get('partyType');
    return ok(pm.docRequirements.filter((r) => !t || r.partyType === t));
  }

  const tm = path.match(
    /^\/api\/v1\/commercial\/quotation-templates(?:\/([^/]+))?(?:\/(activate|deactivate))?$/,
  );
  if (tm) {
    const [, id, act] = tm;
    if (method === 'GET') {
      if (!can('commercial.config.view')) return forbidden('commercial.config.view');
      if (!id) return ok(pm.templates);
      const t = pm.templates.find((x) => x.template.id === id);
      return t ? ok(t.template) : notFound();
    }
    if (!can('commercial.config.manage')) return forbidden('commercial.config.manage');
    const b = body();
    record(b);
    const header = (x: Rec) => ({
      code: x.code,
      name: x.name,
      divisionId: x.divisionId ?? null,
      defaultValidityDays: x.defaultValidityDays,
      commercialTermsId: x.commercialTermsId ?? null,
      printFormatId: x.printFormatId ?? null,
      warehouseId: x.warehouseId ?? null,
      remittanceBankAccountId: x.remittanceBankAccountId ?? null,
      proposalDefaultsJson: stored(x.proposalDefaults),
      commercialTermClausesJson: stored(x.commercialTermClauses),
      requiredDocumentsJson: stored(x.requiredDocuments),
    });
    const lines = (x: Rec, tid: string) =>
      ((x.lines as Rec[] | null) ?? []).map((l, i) => ({
        ...l,
        id: `${tid}-l${i + 1}`,
        quotationTemplateId: tid,
      }));
    if (method === 'POST' && !id) {
      if (!String(b.code ?? '').trim() || !String(b.name ?? '').trim())
        return {
          status: 400,
          body: { title: 'Validation Error', status: 400, detail: 'Code and name are required.' },
        };
      const tid = `tpl-${pm.templates.length + 1}`;
      const dto = {
        template: { ...header(b), id: tid, isActive: true, concurrencyStamp: 'tp-1' },
        lines: lines(b, tid),
      };
      pm.templates.push(dto);
      return ok(dto, 201);
    }
    const cur = pm.templates.find((x) => x.template.id === id);
    if (!cur) return notFound();
    if (b.concurrencyStamp !== cur.template.concurrencyStamp) return conflict();
    const stamp = `${String(cur.template.concurrencyStamp)}+`;
    if (act) {
      Object.assign(cur.template, { isActive: act === 'activate', concurrencyStamp: stamp });
      return ok(cur.template);
    }
    if (method === 'PUT') {
      Object.assign(cur.template, header(b), { concurrencyStamp: stamp });
      cur.lines = lines(b, cur.template.id as string);
      return ok(cur);
    }
    return undefined;
  }

  const qm = path.match(/^\/api\/v1\/commercial\/quotations\/([^/]+)(\/duplicate|\/accept)?$/);
  if (!qm || ['select-rate'].includes(qm[1]!)) return undefined;
  const quotes = (state.masters.quotations ??= []);
  const x = quotes.find((q) => q.id === qm[1]);
  if (!x) return undefined;
  const banks = state.masters['acc-company-bank-accounts'] ?? [];
  const snapshot = (q: Rec) => {
    const bk = banks.find((b) => b.id === q.remittanceBankAccountId);
    q.remittanceBankAccount = bk
      ? {
          bankAccountId: bk.id,
          accountCode: bk.accountCode,
          accountName: bk.accountName,
          maskedAccountNumber: bk.maskedAccountNumber,
          currencyCode: bk.currencyCode,
          accountType: bk.accountType,
          bankName: bk.bankNameOverride ?? null,
        }
      : null;
  };
  const sub = qm[2];
  if (method === 'GET' && !sub) {
    snapshot(x);
    return ok(x);
  }
  if (method === 'POST' && sub === '/duplicate') {
    if (!can('commercial.quotation.manage')) return forbidden('commercial.quotation.manage');
    const b = body();
    record(b);
    const copy: Rec = {
      ...structuredClone(x),
      id: `qt-${quotes.length + 1}`,
      quotationNumber: b.newQuotationNumber,
      quotationDate: b.quotationDate,
      validFrom: b.validFrom ?? b.quotationDate,
      validUntil: b.validUntil ?? x.validUntil,
      status: 'Draft',
      currentRevisionNumber: 1,
      concurrencyStamp: 'qs-1',
      acceptedByName: null,
      acceptedByDesignation: null,
      acceptedDate: null,
    };
    quotes.push(copy);
    return ok(copy, 201);
  }
  const stamp = url.searchParams.get('concurrencyStamp');
  if (method === 'POST' && sub === '/accept') {
    const b = body();
    record(b);
    if ((stamp ?? b.concurrencyStamp) !== x.concurrencyStamp) return conflict();
    Object.assign(x, {
      status: 'Accepted',
      acceptedByName: b.acceptedByName ?? null,
      acceptedByDesignation: b.acceptedByDesignation ?? null,
      acceptedDate: b.acceptedDate ?? null,
      concurrencyStamp: `${String(x.concurrencyStamp)}+`,
    });
    return ok(x);
  }
  if (method === 'PUT' && !sub) {
    const b = body();
    record(b);
    if (b.concurrencyStamp !== x.concurrencyStamp) return conflict();
    // UpdateQuotationRequest: omitted fields keep their value; clear* flags empty them.
    const clears: Record<string, string> = {
      clearProposalDetails: 'proposalDetails',
      clearWarehouseId: 'warehouseId',
      clearRemittanceBankAccount: 'remittanceBankAccountId',
      clearRequiredDocuments: 'requiredDocuments',
      clearCommercialTermClauses: 'commercialTermClauses',
    };
    for (const [k, v] of Object.entries(b)) {
      if (k === 'concurrencyStamp' || k in clears) continue;
      if (v !== null && v !== undefined) x[k] = v;
    }
    for (const [flag, field] of Object.entries(clears)) if (b[flag] === true) x[field] = null;
    x.concurrencyStamp = `${String(x.concurrencyStamp)}+`;
    snapshot(x);
    return ok(x);
  }
  return undefined;
}
