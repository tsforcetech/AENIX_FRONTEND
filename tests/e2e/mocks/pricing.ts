import type { Request } from '@playwright/test';

/**
 * Test harness only (DELTA-1221 pricing): price overrides (BE-153, PricingEndpoints.cs /overrides),
 * the customer discount suggestion (BE-151) and the buying-rate lookup with vendor (BE-132). Served only
 * when `state.pricingDelta` is seeded. Shapes follow openapi-v1.json (PricingOverrideAuditDto,
 * CustomerDiscountSuggestionDto, RateLookupResultDto).
 */
type Rec = Record<string, unknown>;
export interface PricingDeltaMock {
  overrides: Rec[];
  seq: number;
  /** GET /commercial/customers/{id}/discount-suggestion answer (404 when absent). */
  discountSuggestion?: Rec;
  /** POST /pricing/rate-lookup (rateType Buying) candidates. */
  buyingCandidates?: Rec[];
  /** Selling-rate candidates for select-rate when a project/site scope is sent (BE-186). */
  scopedCandidates?: Rec[];
  /** BE-153: approving this override answers 403 PriceOverrideSelfApprovalForbidden (as if requested by the caller). */
  selfApprovalFor?: string;
}
/** The signed-in mock user's id (tests/e2e/mock-api.ts GET /auth/me). */
export const SIGNED_IN_ID = '9a1b2c3d-0000-0000-0000-000000000001';
export interface MockReply {
  status: number;
  body: unknown;
}

const forbid = (detail: string): MockReply => ({
  status: 403,
  body: { title: 'Forbidden', status: 403, detail },
});

export function handlePricingDelta(
  m: PricingDeltaMock,
  req: Request,
  url: URL,
  method: string,
  permissions: string[],
  record: (url: string, body: unknown) => void,
): MockReply | undefined {
  const path = url.pathname;
  const has = (p: string) => permissions.includes(p);
  if (path === '/api/v1/pricing/overrides' && method === 'POST') {
    const b = req.postDataJSON() as Rec;
    record(path, b);
    if (!has('pricing.override')) return forbid('Access denied.');
    if (!String(b.reason ?? '').trim())
      return { status: 400, body: { title: 'BadRequest', status: 400, detail: 'Reason is mandatory.' } };
    const id = `ovr-${++m.seq}`;
    m.overrides.push({
      id,
      companyId: 'c',
      customerId: b.customerId ?? null,
      serviceId: b.serviceId ?? null,
      sourceDocumentType: b.sourceDocumentType,
      sourceDocumentId: b.sourceDocumentId,
      sourceDocumentRevision: b.sourceDocumentRevision ?? null,
      rateType: b.rateType,
      rateCardId: b.rateCardId ?? null,
      rateLineId: b.rateLineId ?? null,
      rateVersion: b.rateVersion ?? null,
      originalRate: b.originalRate,
      proposedRate: b.proposedRate,
      currency: b.currency,
      uom: String(b.uom).toUpperCase(),
      overrideReason: b.reason,
      status: 'Requested',
      approvalReference: null,
      approvedByUserId: null,
      approvedAtUtc: null,
      consumedByDocumentId: null,
      consumedAtUtc: null,
      correlationId: 'corr',
      actorUserId: '9a1b2c3d-0000-0000-0000-000000000001',
      createdAtUtc: `2026-12-21T09:00:0${m.seq}Z`,
      decisionReason: null,
    });
    return {
      status: 200,
      body: {
        overrideId: id,
        status: 'Requested',
        createdAtUtc: '2026-12-21T09:00:00Z',
        message: 'Recorded.',
      },
    };
  }
  if (path === '/api/v1/pricing/overrides' && method === 'GET') {
    if (!has('pricing.override') && !has('pricing.selling_rate.view')) return forbid('Access denied.');
    const q = (k: string) => url.searchParams.get(k);
    const items = m.overrides.filter(
      (o) =>
        (!q('status') || o.status === q('status')) &&
        (!q('sourceDocumentId') || o.sourceDocumentId === q('sourceDocumentId')) &&
        (!q('sourceDocumentType') || o.sourceDocumentType === q('sourceDocumentType')),
    );
    return { status: 200, body: { items, totalCount: items.length, page: 1, pageSize: 50 } };
  }
  const dm = path.match(/^\/api\/v1\/pricing\/overrides\/([^/]+)\/(approve|reject)$/);
  if (dm && method === 'POST') {
    const b = (req.postDataJSON() as Rec | null) ?? {};
    record(path, b);
    if (!has('pricing.override.approve')) return forbid('Access denied.');
    const o = m.overrides.find((x) => x.id === dm[1]);
    if (!o) return { status: 404, body: { title: 'NotFound', status: 404 } };
    if (o.status !== 'Requested')
      return {
        status: 409,
        body: {
          title: 'Conflict',
          status: 409,
          detail: `Pricing override is already '${String(o.status)}'.`,
        },
      };
    if (dm[2] === 'approve' && (o.actorUserId === SIGNED_IN_ID || m.selfApprovalFor === o.id))
      return {
        status: 403,
        body: {
          title: 'Forbidden',
          status: 403,
          detail: 'You cannot approve a pricing override that you requested.',
          errorCode: 'PriceOverrideSelfApprovalForbidden',
        },
      };
    if (dm[2] === 'reject' && !String(b.reason ?? '').trim())
      return {
        status: 400,
        body: { title: 'BadRequest', status: 400, detail: 'Rejection reason is required.' },
      };
    Object.assign(o, {
      status: dm[2] === 'approve' ? 'Approved' : 'Rejected',
      approvedByUserId: 'approver',
      approvedAtUtc: '2026-12-21T10:00:00Z',
      approvalReference: b.approvalReference ?? null,
      decisionReason: b.reason ?? null,
    });
    return { status: 200, body: o };
  }
  const ds = path.match(/^\/api\/v1\/commercial\/customers\/([^/]+)\/discount-suggestion$/);
  if (ds && method === 'GET') {
    if (!m.discountSuggestion) return { status: 404, body: { title: 'NotFound', status: 404 } };
    return { status: 200, body: { ...m.discountSuggestion, customerId: ds[1] } };
  }
  if (path === '/api/v1/pricing/rate-lookup' && method === 'POST' && m.buyingCandidates) {
    const b = req.postDataJSON() as Rec;
    if (b.rateType !== 'Buying') return undefined;
    record(path, b);
    if (!has('pricing.buying_rate.view')) return forbid('Access denied.');
    const c = m.buyingCandidates.filter(
      (x) => x.serviceId === b.serviceId && (!b.vendorId || x.vendorId === b.vendorId),
    );
    return {
      status: 200,
      body: {
        matchStatus: c.length === 0 ? 'NoMatch' : c.length === 1 ? 'ExactMatch' : 'MultipleMatches',
        candidates: c,
        notes: null,
      },
    };
  }
  return undefined;
}
