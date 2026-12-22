/**
 * Saved estimated cost and planned vendor on commercial lines (Dec-21 delta, BE-129/130/131/132).
 * Contract: AddQuotationLineRequest / CreateQuotationLineRequest plannedVendorId, costSourceType
 * ("BuyingRate" | "StandardCost" | "Manual"), estimatedUnitCost, costCurrency, costRateCardId/LineId/Version,
 * manualCostReason. Server rules (handoff COMMERCIAL-003): BuyingRate must be an active buying rate line
 * (authoritative rate is the server's); StandardCost uses the service master; Manual needs
 * commercial.project.cost_manage or operations.job.cost_manage and a reason. Cost is visible only with
 * pricing.buying_rate.view, commercial.project.cost_view or operations.job.cost_view — the server says so
 * with costVisible; false/null means "hidden", never zero.
 */

export const COST_VIEW_PERMS = [
  'pricing.buying_rate.view',
  'commercial.project.cost_view',
  'operations.job.cost_view',
] as const;
export const COST_MANAGE_PERMS = ['commercial.project.cost_manage', 'operations.job.cost_manage'] as const;

/** RateCandidateDto fields used for a buying (vendor) rate. */
export interface BuyingCandidate {
  rateCardId: string;
  rateCardCode?: string | null;
  rateLineId: string;
  rateVersion: number | string;
  unitRate: number | string;
  currency: string;
  unitOfMeasure?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  vendorCode?: string | null;
}

export type CostSource = '' | 'keep' | 'BuyingRate' | 'StandardCost' | 'Manual';

export interface CostChoice {
  vendorId: string;
  source: CostSource;
  pick?: BuyingCandidate;
  manualCost: string;
  reason: string;
}

export const COST_SOURCE_LABEL: Record<string, string> = {
  BuyingRate: 'Vendor rate',
  BuyingRateCard: 'Vendor rate',
  StandardCost: 'Standard cost',
  Manual: 'Typed cost',
};

/** Problem with the cost choice, in plain words; undefined when it can be sent. */
export function costProblem(c: CostChoice): string | undefined {
  if (c.source === 'BuyingRate' && !c.pick)
    return 'Find the vendor rate and choose one, or pick another cost.';
  if (c.source === 'Manual') {
    if (c.manualCost.trim() === '' || !(Number(c.manualCost) >= 0)) return 'Enter the unit cost.';
    if (!c.reason.trim()) return 'Give the reason for the typed cost.';
  }
  return undefined;
}

/**
 * Request fields for the choice. '' sends only the vendor (the server suggests the service's default vendor
 * when none is given on a new line); 'keep' leaves the saved cost as it is (resent by keptLineFields).
 */
export function costFields(c: CostChoice, currency: string): Record<string, unknown> {
  const vendor = c.vendorId || c.pick?.vendorId || null;
  const base = { plannedVendorId: vendor };
  if (c.source === 'BuyingRate' && c.pick)
    return {
      ...base,
      costSourceType: 'BuyingRate',
      estimatedUnitCost: Number(c.pick.unitRate),
      costCurrency: c.pick.currency,
      costRateCardId: c.pick.rateCardId,
      costRateLineId: c.pick.rateLineId,
      costRateVersion: Number(c.pick.rateVersion),
      manualCostReason: null,
    };
  if (c.source === 'StandardCost')
    return {
      ...base,
      costSourceType: 'StandardCost',
      estimatedUnitCost: null,
      costCurrency: null,
      costRateCardId: null,
      costRateLineId: null,
      costRateVersion: null,
      manualCostReason: null,
    };
  if (c.source === 'Manual')
    return {
      ...base,
      costSourceType: 'Manual',
      estimatedUnitCost: Number(c.manualCost),
      costCurrency: currency,
      costRateCardId: null,
      costRateLineId: null,
      costRateVersion: null,
      manualCostReason: c.reason.trim(),
    };
  return base;
}

/** RateLookupQuery for a buying rate of this service (vendor optional: null lists every vendor). */
export const buyingLookupBody = (o: {
  serviceId: string;
  vendorId: string;
  currency: string;
  uom: string;
  date: string;
  quantity?: number;
  customerProjectId?: string | null;
  warehouseId?: string | null;
}) => ({
  rateType: 'Buying',
  customerId: null,
  vendorId: o.vendorId || null,
  serviceId: o.serviceId,
  currency: o.currency,
  unitOfMeasure: o.uom,
  effectiveDate: o.date,
  quantity: o.quantity ?? null,
  customerProjectId: o.customerProjectId ?? null,
  warehouseId: o.warehouseId ?? null,
});

/** Margin as people read it, from the server figures; '—' when the server gives none (e.g. mixed currency). */
export const marginText = (profit: unknown, pct: unknown) =>
  profit === null || profit === undefined
    ? undefined
    : `${Number(profit) < 0 ? 'Loss' : 'Margin'} ${Math.abs(Number(profit)).toFixed(2)}${
        pct === null || pct === undefined ? '' : ` · ${Number(pct).toFixed(1)}%`
      }`;
