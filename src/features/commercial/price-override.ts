/**
 * BE-153 price overrides on quotation lines (Dec-21 delta). Contract: PricingOverrideRequest,
 * PricingOverrideAuditDto, PricingOverrideDecisionRequest (POST/GET /api/v1/pricing/overrides,
 * POST …/{id}/approve | /reject). Rules (backend CommercialService.ResolveAndValidateLinePricingAsync and
 * ValidateApprovedOverrideAsync, PricingService.*PricingOverrideAsync):
 *  - a line whose price comes from the customer's agreed rate (negotiated rate or price list, with a rate
 *    card/line/version) can only take a different price through an approved Selling override;
 *  - the request needs a saved document (sourceDocumentId = quotation id) and a reason;
 *  - approve needs pricing.override.approve; reject also needs a reason; a decided request answers 409;
 *  - applying: rateSourceType "Override", the same rate card/line/version, pricingOverrideAuditId and
 *    unitSellingPrice = proposedRate exactly; an override already used by another document is refused.
 * These helpers only decide what the screen offers; the server re-validates everything.
 */

export const OVERRIDE_PERM = 'pricing.override';
export const OVERRIDE_APPROVE_PERM = 'pricing.override.approve';
export const OVERRIDES = '/api/v1/pricing/overrides';

/** PricingOverrideAuditDto (the fields the screens read). */
export interface PriceOverride {
  id: string;
  customerId: string | null;
  serviceId: string | null;
  sourceDocumentType: string;
  sourceDocumentId: string;
  sourceDocumentRevision?: number | string | null;
  rateType: string;
  rateCardId: string | null;
  rateLineId: string | null;
  rateVersion: number | string | null;
  originalRate: number | string;
  proposedRate: number | string;
  currency: string;
  uom: string;
  overrideReason: string;
  status: string;
  approvalReference?: string | null;
  approvedByUserId?: string | null;
  approvedAtUtc?: string | null;
  consumedByDocumentId?: string | null;
  consumedAtUtc?: string | null;
  actorUserId: string;
  createdAtUtc: string;
  decisionReason?: string | null;
}

export const OVERRIDE_STATUSES = ['Requested', 'Approved', 'Rejected'] as const;

/** Rate sources that are the customer's agreed rate (a rate card line), not a typed or standard price. */
const AGREED_SOURCES = ['sellingnegotiated', 'pricelist', 'standardpricelist'];

export interface OverrideLine {
  id: string;
  serviceId: string;
  unitOfMeasure: string;
  currency?: string | null;
  unitSellingPrice: number | string;
  rateSourceType?: string | null;
  rateCardId?: string | null;
  rateLineId?: string | null;
  rateVersion?: number | string | null;
  pricingOverrideAuditId?: string | null;
  isUnpriced?: boolean | null;
}

/** The line is priced from an agreed rate card line, so a different price needs an approved override. */
export const hasAgreedRate = (l: OverrideLine) =>
  !l.isUnpriced &&
  AGREED_SOURCES.includes(String(l.rateSourceType ?? '').toLowerCase()) &&
  !!l.rateCardId &&
  !!l.rateLineId &&
  l.rateVersion != null;

const same = (a?: string | null, b?: string | null) =>
  (a ?? '').trim().toUpperCase() === (b ?? '').trim().toUpperCase();

/**
 * The override that belongs to this line: the one already attached to it, else the newest request for the
 * same service, unit and rate line (the contract keys overrides by document, not by line).
 */
export function overrideForLine(
  line: OverrideLine,
  list: readonly PriceOverride[],
): PriceOverride | undefined {
  if (line.pricingOverrideAuditId) {
    const attached = list.find((o) => o.id === line.pricingOverrideAuditId);
    if (attached) return attached;
  }
  return list
    .filter(
      (o) =>
        same(o.rateType, 'Selling') &&
        o.serviceId === line.serviceId &&
        same(o.uom, line.unitOfMeasure) &&
        (!o.rateLineId || !line.rateLineId || o.rateLineId === line.rateLineId),
    )
    .sort((a, b) => String(b.createdAtUtc).localeCompare(String(a.createdAtUtc)))[0];
}

export type OverrideState =
  | { kind: 'none' }
  | { kind: 'requested'; o: PriceOverride }
  | { kind: 'approved'; o: PriceOverride }
  | { kind: 'rejected'; o: PriceOverride }
  | { kind: 'applied'; o: PriceOverride };

/** Where the line stands with its override, as the screen shows it. */
export function overrideState(line: OverrideLine, o: PriceOverride | undefined): OverrideState {
  if (!o) return { kind: 'none' };
  if (line.pricingOverrideAuditId === o.id && String(line.rateSourceType).toLowerCase() === 'override')
    return { kind: 'applied', o };
  const s = o.status.toLowerCase();
  if (s === 'approved') return o.consumedByDocumentId ? { kind: 'applied', o } : { kind: 'approved', o };
  if (s === 'rejected') return { kind: 'rejected', o };
  return { kind: 'requested', o };
}

/** The line may ask for a different price now (agreed rate, nothing pending or approved for it). */
export const canRequestOverride = (line: OverrideLine, st: OverrideState) =>
  hasAgreedRate(line) && (st.kind === 'none' || st.kind === 'rejected');

/** PricingOverrideRequest for a saved quotation line. */
export function overrideRequestBody(
  q: { id: string; customerId: string; currency: string; currentRevisionNumber?: number | string | null },
  line: OverrideLine,
  proposedRate: number,
  reason: string,
): Record<string, unknown> {
  return {
    sourceDocumentType: 'Quotation',
    sourceDocumentId: q.id,
    sourceDocumentRevision: q.currentRevisionNumber == null ? null : Number(q.currentRevisionNumber),
    rateType: 'Selling',
    rateCardId: line.rateCardId ?? null,
    rateLineId: line.rateLineId ?? null,
    rateVersion: line.rateVersion == null ? null : Number(line.rateVersion),
    originalRate: Number(line.unitSellingPrice),
    proposedRate,
    currency: line.currency || q.currency,
    uom: line.unitOfMeasure,
    reason: reason.trim(),
    customerId: q.customerId,
    serviceId: line.serviceId,
  };
}

/** The pricing an approved override puts on the line (fed to quoteLineBody). */
export function appliedPricing(line: OverrideLine, o: PriceOverride): Record<string, unknown> {
  return {
    unitSellingPrice: Number(o.proposedRate),
    rateSourceType: 'Override',
    rateCardId: o.rateCardId ?? line.rateCardId ?? null,
    rateLineId: o.rateLineId ?? line.rateLineId ?? null,
    rateVersion: o.rateVersion ?? line.rateVersion ?? null,
    pricingOverrideAuditId: o.id,
    isUnpriced: false,
    manualPriceReason: null,
  };
}

/** Problem with a proposed price, in plain words; undefined when it can be sent. */
export function proposalProblem(price: string, reason: string, current: number): string | undefined {
  if (price.trim() === '' || !Number.isFinite(Number(price))) return 'Enter the price you propose.';
  if (Number(price) < 0) return 'The price cannot be negative.';
  if (Number(price) === current) return 'That is the agreed rate already. Enter a different price.';
  if (!reason.trim()) return 'Give the reason for the different price.';
  return undefined;
}
