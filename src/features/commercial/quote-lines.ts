import { isUnpricedLine } from '@/shared/ui/line-items';

/**
 * Quotation line rules (FE-INT-08, handoff v1.7 §6.1): lines of a draft quotation can be changed with
 * PUT /commercial/quotations/{id}/lines/{lineId} (AddQuotationLineRequest → QuotationLineDto) and removed
 * with DELETE …/lines/{lineId}?concurrencyStamp= (→ QuotationDto). Both need commercial.quotation.manage;
 * a manual price also needs commercial.quotation.manual_price and a reason. The server re-validates the
 * price and refuses submit while any line is unpriced — these helpers only decide what the screen offers.
 */

export interface QuoteLineLike {
  serviceId: string;
  description: string;
  quantity: number | string;
  unitOfMeasure: string;
  currency?: string | null;
  unitSellingPrice: number | string;
  lineAmount?: number | string | null;
  rateSourceType?: string | null;
  rateCardId?: string | null;
  rateLineId?: string | null;
  rateVersion?: number | string | null;
  pricingOverrideAuditId?: string | null;
  remarks?: string | null;
  isUnpriced?: boolean | null;
  manualPriceReason?: string | null;
  discountType?: string | null;
  discountValue?: number | string | null;
  discountAmount?: number | string | null;
  plannedVendorId?: string | null;
  costSourceType?: string | null;
  estimatedUnitCost?: number | string | null;
  costCurrency?: string | null;
  costRateCardId?: string | null;
  costRateLineId?: string | null;
  costRateVersion?: number | string | null;
  manualCostReason?: string | null;
}

/** Statuses in which the server accepts line changes (CommercialStatuses.Quotation.Draft). */
export const quoteLinesEditable = (status: string) => status === 'Draft';

export interface LineChange {
  serviceId: string;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  /** unitSellingPrice, rateSourceType, rateCardId/LineId/Version, isUnpriced, manualPriceReason. */
  pricing: Record<string, unknown>;
  /** Discount, planned vendor or cost fields the user changed (they replace the kept ones). */
  extra?: Record<string, unknown>;
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

/**
 * Fields the server does NOT keep when a line PUT leaves them out (CommercialService.UpdateQuotationLineAsync,
 * Dec-21 delta): the line discount (BE-144), the planned vendor (BE-129) and, for users who may set costs,
 * the saved estimated cost (BE-130). They are sent back as they are unless the user changed them. A legacy
 * package discount with no type is kept as an amount. Cost is resent only when the server showed it
 * (masked cost stays null and the server keeps the hidden figure).
 */
export function keptLineFields(l: QuoteLineLike): Record<string, unknown> {
  const amount = num(l.discountAmount);
  const type = l.discountType ?? (amount ? 'Amount' : null);
  const cost = l.costSourceType
    ? {
        costSourceType: l.costSourceType,
        estimatedUnitCost: num(l.estimatedUnitCost),
        costCurrency: l.costCurrency ?? null,
        costRateCardId: l.costRateCardId ?? null,
        costRateLineId: l.costRateLineId ?? null,
        costRateVersion: num(l.costRateVersion),
        manualCostReason: l.manualCostReason ?? null,
      }
    : {};
  return {
    discountType: type,
    discountValue: type ? (num(l.discountValue) ?? amount) : null,
    discountPercent: null,
    discountAmount: null,
    plannedVendorId: l.plannedVendorId ?? null,
    ...cost,
  };
}

/** AddQuotationLineRequest for PUT …/lines/{lineId}; every contract field is sent (nullable → null). */
export function quoteLineBody(
  existing: QuoteLineLike,
  change: LineChange,
  currency: string,
  concurrencyStamp: string,
): Record<string, unknown> {
  const p = change.pricing;
  const unpriced = !!p.isUnpriced || p.rateSourceType === 'UnpricedDraft';
  return {
    serviceId: change.serviceId,
    description: change.description,
    quantity: change.quantity,
    unitOfMeasure: change.unitOfMeasure,
    currency,
    unitSellingPrice: unpriced ? 0 : p.unitSellingPrice,
    rateSourceType: unpriced ? 'UnpricedDraft' : (p.rateSourceType ?? null),
    rateCardId: unpriced ? null : (p.rateCardId ?? null),
    rateLineId: unpriced ? null : (p.rateLineId ?? null),
    rateVersion: unpriced ? null : (p.rateVersion ?? null),
    // An approved override stays attached only while the line keeps its override price (BE-153).
    pricingOverrideAuditId:
      !unpriced && p.rateSourceType === 'Override'
        ? ((p.pricingOverrideAuditId as string | null | undefined) ?? existing.pricingOverrideAuditId ?? null)
        : null,
    remarks: existing.remarks ?? null,
    concurrencyStamp,
    isUnpriced: unpriced,
    manualPriceReason: p.rateSourceType === 'Manual' ? String(p.manualPriceReason ?? '').trim() : null,
    ...keptLineFields(existing),
    ...(unpriced ? { discountType: null, discountValue: null } : {}),
    ...change.extra,
  };
}

/** The line's current pricing, as "Keep the current price" sends it back unchanged. */
export function currentPricing(l: QuoteLineLike): Record<string, unknown> {
  return {
    unitSellingPrice: Number(l.unitSellingPrice),
    rateSourceType: l.rateSourceType ?? null,
    rateCardId: l.rateCardId ?? null,
    rateLineId: l.rateLineId ?? null,
    rateVersion: l.rateVersion ?? null,
    pricingOverrideAuditId: l.pricingOverrideAuditId ?? null,
    isUnpriced: isUnpricedLine(l),
    manualPriceReason: l.manualPriceReason ?? null,
  };
}

export interface QuoteTotals {
  /** Sum of the priced lines only (server lineAmount). */
  pricedSubtotal: number;
  pricedCount: number;
  unpricedCount: number;
  /** A complete total exists only when every line is priced. */
  complete: boolean;
}

export function quoteTotals(lines: readonly QuoteLineLike[]): QuoteTotals {
  let pricedSubtotal = 0;
  let pricedCount = 0;
  for (const l of lines) {
    if (isUnpricedLine(l)) continue;
    pricedCount += 1;
    pricedSubtotal += Number(l.lineAmount ?? Number(l.quantity) * Number(l.unitSellingPrice)) || 0;
  }
  const unpricedCount = lines.length - pricedCount;
  return {
    pricedSubtotal: Math.round(pricedSubtotal * 100) / 100,
    pricedCount,
    unpricedCount,
    complete: lines.length > 0 && unpricedCount === 0,
  };
}

/** Why Submit is blocked, in plain words; undefined when it can be submitted. */
export function submitBlock(lines: readonly QuoteLineLike[]): string | undefined {
  if (!lines.length) return 'Add at least one line before submitting.';
  const n = quoteTotals(lines).unpricedCount;
  if (n)
    return `${n} line${n > 1 ? 's are' : ' is'} not priced yet. Price ${n > 1 ? 'them' : 'it'} (pencil on the line) before submitting.`;
  return undefined;
}
