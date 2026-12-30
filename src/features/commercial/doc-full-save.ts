import { costFields, costProblem, type CostChoice } from './line-cost-save';
import { discountFields, discountProblem } from './discounts';
import { linePricing, pricingKey, savedLine, type PricedLine } from './PricedLines';

/**
 * R3-COM (B3/B4) — one atomic Save for a draft quotation or sales order:
 *   PUT /api/v1/commercial/quotations/{id}/full   (UpdateQuotationFullRequest  → QuotationDto)
 *   PUT /api/v1/commercial/sales-orders/{id}/full (UpdateSalesOrderFullRequest → SalesOrderDto)
 * `lines` is the complete collection the document should have after the save: a line with its saved `id`
 * is updated, a line with `id: null` is added and a saved line left out is removed. One concurrency stamp;
 * the server saves everything or nothing (backend CommercialService.UpdateQuotationFullAsync,
 * SalesOrderService.UpdateSalesOrderFullAsync at AENIX 38d52f3).
 *
 * What the server does with a field that is null or left out decides what is sent here:
 *  - Cost (both): the seven cost fields are left OUT for a line whose cost the user did not change, so the
 *    server keeps the saved cost (CommercialCostCalculator.ShouldPreserveExistingCostOnFullSave). Redacted
 *    (masked) cost is never sent back as empty values.
 *  - Quotation line discount: the server takes the discount fields as sent (null = no discount), so a saved
 *    line always carries its current discount. Fixed-price package lines leave the discount out (kept).
 *  - Sales-order line discount, planned vendor, project and site: null keeps the saved value, so they are
 *    sent only when changed (a cleared discount is sent as 0 %).
 *  - Quotation planned vendor, project and site: null keeps the saved value; sent as they are.
 *  - Charge metadata (quotation only; chargeKind, rateDisplayText, minimumCharge, chargingPeriod): null keeps
 *    the saved value, an empty text clears it, so it is sent only when changed. A saved minimum charge
 *    cannot be removed (null keeps it) — the screen says so instead of sending something else.
 *  - Source-linked sales-order lines (from a quotation or contract) are sent with their saved commercial
 *    fields unchanged; the server keeps them as they are (any change is refused).
 */

/** The per-line extras edited under "Line details" on the full edit screen. */
export interface LineDetails {
  discountType: string;
  discountValue: string;
  /** Confirmed customer default discount source (BE-151); '' = not applied. */
  useDefault: string;
  projectId: string;
  siteId: string;
  chargeKind: string;
  rateDisplayText: string;
  minimumCharge: string;
  chargingPeriod: string;
  cost: CostChoice;
}

/** Saved-line fields read into LineDetails (QuotationLineDto / SalesOrderLineDto). */
export interface SavedLineFields {
  id: string;
  serviceId: string;
  description?: string | null;
  unitOfMeasure: string;
  currency?: string | null;
  unitSellingPrice: number | string;
  isUnpriced?: boolean | null;
  remarks?: unknown;
  discountType?: string | null;
  discountValue?: number | string | null;
  discountAmount?: number | string | null;
  plannedVendorId?: string | null;
  costSourceType?: string | null;
  customerProjectId?: string | null;
  warehouseId?: string | null;
  chargeKind?: unknown;
  rateDisplayText?: unknown;
  minimumCharge?: unknown;
  chargingPeriod?: unknown;
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export const blankDetails = (): LineDetails => ({
  discountType: 'Percent',
  discountValue: '',
  useDefault: '',
  projectId: '',
  siteId: '',
  chargeKind: '',
  rateDisplayText: '',
  minimumCharge: '',
  chargingPeriod: '',
  cost: { vendorId: '', source: '', manualCost: '', reason: '' },
});

/** A saved line's details as loaded. A legacy discount with no type is an amount. */
export function detailsOf(l: SavedLineFields): LineDetails {
  const amount = num(l.discountAmount);
  const type = l.discountType ?? (amount ? 'Amount' : null);
  const value = type ? (num(l.discountValue) ?? amount) : undefined;
  const min = num(l.minimumCharge);
  return {
    ...blankDetails(),
    discountType: type ?? 'Percent',
    discountValue: value ? String(value) : '',
    projectId: l.customerProjectId ?? '',
    siteId: l.warehouseId ?? '',
    chargeKind: str(l.chargeKind),
    rateDisplayText: str(l.rateDisplayText),
    minimumCharge: min === undefined ? '' : String(min),
    chargingPeriod: str(l.chargingPeriod),
    cost: {
      vendorId: l.plannedVendorId ?? '',
      source: l.costSourceType ? 'keep' : '',
      manualCost: '',
      reason: '',
    },
  };
}

/** Details for template charge metadata (BE-136 template lines). */
export function detailsFromMeta(m: {
  chargeKind?: string | null;
  rateDisplayText?: string | null;
  minimumCharge?: number | null;
  chargingPeriod?: string | null;
}): LineDetails {
  return {
    ...blankDetails(),
    chargeKind: m.chargeKind ?? '',
    rateDisplayText: m.rateDisplayText ?? '',
    minimumCharge: m.minimumCharge == null ? '' : String(m.minimumCharge),
    chargingPeriod: m.chargingPeriod ?? '',
  };
}

/** A saved line as a grid row of the full edit screen, with its line details as loaded. */
export function savedRow(
  l: SavedLineFields & {
    quantity: number | string;
    description: string;
    rateSourceType?: string | null;
    rateCardId?: string | null;
    rateLineId?: string | null;
    rateVersion?: number | string | null;
    pricingOverrideAuditId?: string | null;
    manualPriceReason?: unknown;
  },
): PricedLine {
  const d = detailsOf(l);
  const row: PricedLine = { ...savedLine(l), details: d, detailsBase: d };
  return { ...row, savedKey: pricingKey(row) };
}

const rowDetails = (l: PricedLine) => l.details ?? blankDetails();
const hasDiscount = (d: LineDetails) => d.discountValue.trim() !== '' && Number(d.discountValue) > 0;
const sameDiscount = (a: LineDetails, b: LineDetails) =>
  hasDiscount(a) === hasDiscount(b) &&
  (!hasDiscount(a) ||
    (a.discountType === b.discountType && Number(a.discountValue) === Number(b.discountValue)));
const sameCharge = (a: LineDetails, b: LineDetails) =>
  a.chargeKind === b.chargeKind &&
  a.rateDisplayText.trim() === b.rateDisplayText.trim() &&
  num(a.minimumCharge.trim()) === num(b.minimumCharge.trim()) &&
  a.chargingPeriod.trim() === b.chargingPeriod.trim();
/** The user picked a new cost (vendor rate, standard cost or a typed cost). */
export const costChanged = (d: LineDetails) =>
  d.cost.source === 'BuyingRate' || d.cost.source === 'StandardCost' || d.cost.source === 'Manual';

/** The seven cost fields, only when the cost was changed (otherwise they are left out). */
function costPart(d: LineDetails, currency: string): Record<string, unknown> {
  if (!costChanged(d)) return {};
  const { plannedVendorId: _v, ...cost } = costFields(d.cost, currency);
  void _v;
  return cost;
}

function chargePart(d: LineDetails, base: LineDetails | undefined): Record<string, unknown> {
  if (base && sameCharge(d, base)) return {};
  const min = d.minimumCharge.trim();
  if (!base && !d.chargeKind && !d.rateDisplayText.trim() && !min && !d.chargingPeriod.trim()) return {};
  // An empty text clears a saved value (the server reads null as "keep").
  return {
    chargeKind: d.chargeKind || (base ? '' : null),
    rateDisplayText: d.rateDisplayText.trim() || (base ? '' : null),
    minimumCharge: min === '' ? null : Number(min),
    chargingPeriod: d.chargingPeriod.trim() || (base ? '' : null),
  };
}

function defaultDiscountPart(d: LineDetails, unpriced: boolean, disc: Record<string, unknown>) {
  return !unpriced && d.useDefault && !disc.discountType
    ? { applyDefaultDiscount: true, defaultDiscountSource: d.useDefault }
    : {};
}

/** Is this quotation line part of a service package (priced by the package rules, not editable here)? */
export const isPackageLine = (l: { rateSourceType?: string | null }) => l.rateSourceType === 'ServicePackage';

/** UpdateQuotationFullLineRequest for a grid row (saved row → its id; new row → id null). */
export function quoteFullLine(l: PricedLine, currency: string): Record<string, unknown> {
  const d = rowDetails(l);
  const base = l.savedId ? l.detailsBase : undefined;
  const pricing = linePricing(l);
  const unpriced = !!pricing.isUnpriced;
  const disc = unpriced ? discountFields('', '') : discountFields(d.discountType, d.discountValue);
  const scope =
    !base || d.projectId !== base.projectId || d.siteId !== base.siteId
      ? { customerProjectId: d.projectId || null, warehouseId: d.siteId || null }
      : { customerProjectId: base.projectId || null, warehouseId: base.siteId || null };
  return {
    id: l.savedId ?? null,
    serviceId: l.serviceId,
    description: l.description.trim(),
    quantity: Number(l.quantity),
    unitOfMeasure: l.uom,
    currency,
    ...pricing,
    remarks: l.remarks.trim() || null,
    ...disc,
    ...defaultDiscountPart(d, unpriced, disc),
    plannedVendorId: (costChanged(d) ? d.cost.vendorId || d.cost.pick?.vendorId : d.cost.vendorId) || null,
    ...scope,
    ...chargePart(d, base),
    ...costPart(d, currency),
  };
}

/** A saved fixed-price package line, sent back unchanged (its price, discount and cost are kept). */
export function packageFullLine(l: SavedLineFields & { quantity: number | string }): Record<string, unknown> {
  return {
    id: l.id,
    serviceId: l.serviceId,
    description: l.description ?? '',
    quantity: Number(l.quantity),
    unitOfMeasure: l.unitOfMeasure,
    currency: l.currency ?? null,
    unitSellingPrice: Number(l.unitSellingPrice),
    rateSourceType: 'ServicePackage',
    rateCardId: null,
    rateLineId: null,
    rateVersion: null,
    pricingOverrideAuditId: null,
    isUnpriced: false,
    manualPriceReason: null,
    remarks: typeof l.remarks === 'string' ? l.remarks : null,
    plannedVendorId: l.plannedVendorId ?? null,
    customerProjectId: l.customerProjectId ?? null,
    warehouseId: l.warehouseId ?? null,
  };
}

/** UpdateQuotationFullRequest. `header` holds the header fields (proposal fields only when changed). */
export function quotationFullBody(o: {
  header: Record<string, unknown>;
  rows: readonly PricedLine[];
  packages: readonly (SavedLineFields & { quantity: number | string })[];
  currency: string;
  concurrencyStamp: string;
}): Record<string, unknown> {
  return {
    commercialTerms: null,
    remarks: null,
    ...o.header,
    concurrencyStamp: o.concurrencyStamp,
    lines: [...o.packages.map(packageFullLine), ...o.rows.map((l) => quoteFullLine(l, o.currency))],
  };
}

/** Sales-order line fields the screen does not edit, sent back as saved (the server overwrites them). */
export const SO_LINE_KEEP = [
  'billingProfileId',
  'executionMethodCode',
  'transportMode',
  'expectedServiceDate',
] as const;

/** UpdateSalesOrderFullLineRequest for a grid row. `saved` = the saved line the row updates. */
export function soFullLine(
  l: PricedLine,
  o: {
    id: string | undefined;
    saved?: Record<string, unknown>;
    currency: string;
    expectedServiceDate: string | null;
  },
): Record<string, unknown> {
  const d = rowDetails(l);
  const base = o.id ? l.detailsBase : undefined;
  const pricing = linePricing(l);
  const unpriced = !!pricing.isUnpriced;
  const keep = o.saved
    ? Object.fromEntries(SO_LINE_KEEP.map((k) => [k, o.saved![k] ?? null]))
    : {
        billingProfileId: null,
        executionMethodCode: null,
        transportMode: null,
        expectedServiceDate: o.expectedServiceDate,
      };
  let disc: Record<string, unknown> = {};
  if (!base) disc = unpriced ? {} : discountFields(d.discountType, d.discountValue);
  else if (!sameDiscount(d, base))
    disc =
      hasDiscount(d) && !unpriced
        ? discountFields(d.discountType, d.discountValue)
        : // null would keep the saved discount: a removed discount is sent as 0 %.
          { discountType: 'Percent', discountValue: 0, discountPercent: null, discountAmount: null };
  const vendor = (costChanged(d) ? d.cost.vendorId || d.cost.pick?.vendorId : d.cost.vendorId) || null;
  return {
    id: o.id ?? null,
    serviceId: l.serviceId,
    description: l.description.trim(),
    orderedQuantity: Number(l.quantity),
    unitOfMeasure: l.uom,
    currency: o.currency,
    ...pricing,
    ...keep,
    remarks: l.remarks.trim() || null,
    ...disc,
    ...defaultDiscountPart(d, unpriced, disc),
    ...(!base || vendor !== (base.cost.vendorId || null) ? { plannedVendorId: vendor } : {}),
    ...(!base || d.projectId !== base.projectId ? { customerProjectId: d.projectId || null } : {}),
    ...(!base || d.siteId !== base.siteId ? { warehouseId: d.siteId || null } : {}),
    ...costPart(d, o.currency),
  };
}

/** A source-linked sales-order line (from a quotation or contract), kept exactly as saved. */
export function sourceLinkedFullLine(l: {
  id: string;
  serviceId: string;
  orderedQuantity: number | string;
  unitOfMeasure: string;
  unitSellingPrice: number | string;
  isUnpriced?: boolean | null;
}): Record<string, unknown> {
  return {
    id: l.id,
    serviceId: l.serviceId,
    description: null,
    orderedQuantity: Number(l.orderedQuantity),
    unitOfMeasure: l.unitOfMeasure,
    unitSellingPrice: Number(l.unitSellingPrice),
    isUnpriced: !!l.isUnpriced,
  };
}

/**
 * Problems in a row's line details, keyed by field (request field names) for the form's validation.
 * `charge`: the document carries charge metadata (quotations); `costVisible`: the server shows cost.
 */
export function detailRules(
  lines: readonly PricedLine[],
  o: { costVisible: boolean; charge: boolean },
): Record<string, string | false> {
  const r: Record<string, string | false> = {};
  lines.forEach((l, i) => {
    if (!l.details) return;
    const d = l.details;
    const base = l.savedId ? l.detailsBase : undefined;
    const n = `Line ${i + 1}`;
    const k = (f: string) => `lines.${i}.${f}`;
    const dp = discountProblem(d.discountType, d.discountValue);
    if (dp) r[k('discountValue')] = `${n}: ${dp}`;
    if (o.charge) {
      const min = d.minimumCharge.trim();
      if (min !== '' && !(Number(min) >= 0))
        r[k('minimumCharge')] = `${n}: the minimum charge must be zero or more.`;
      else if (min === '' && base?.minimumCharge.trim())
        r[k('minimumCharge')] =
          `${n}: a saved minimum charge cannot be removed. Enter the amount (0 for none) or keep it.`;
    }
    if (base?.cost.vendorId && !d.cost.vendorId && !costChanged(d))
      r[k('plannedVendorId')] =
        `${n}: a saved planned vendor cannot be cleared here — choose a vendor or keep it.`;
    if (base?.projectId && !d.projectId)
      r[k('customerProjectId')] =
        `${n}: a saved project cannot be cleared here — keep it or remove the line and add it again.`;
    if (base?.siteId && !d.siteId)
      r[k('warehouseId')] =
        `${n}: a saved site cannot be cleared here — keep it or remove the line and add it again.`;
    const cp = o.costVisible ? costProblem(d.cost) : undefined;
    if (cp) r[k('estimatedUnitCost')] = `${n}: ${cp}`;
  });
  return r;
}
