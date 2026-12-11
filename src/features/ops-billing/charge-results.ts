/**
 * Billing response helpers (FE-INT-08, handoff v1.7 §6.2). Pure functions, unit-tested.
 */
type Row = Record<string, unknown>;

/** Storage and handling billing directions the server accepts (LIVE-038: "Receivable" is rejected). */
export const BILLING_DIRECTIONS = ['CustomerCharge', 'VendorObligation'] as const;

export interface HandlingResult {
  charges: Row[];
  totalAmount: number | string | null;
  currencyCode: string | null;
  /** True when the server split the event into one charge per unit of measure. */
  multiUom: boolean;
}

/**
 * POST /operations/warehouse/handling-billing/charges returns a oneOf: a single BillableCharge, or
 * MultiUomHandlingChargesResponse {charges[], totalAmount, currencyCode}. Detected by shape, as the
 * handoff directs (Array.isArray(result.charges)); no wrapper is invented.
 */
export function normalizeHandlingResult(result: unknown): HandlingResult {
  const r = (result ?? {}) as Row;
  if (Array.isArray(r.charges))
    return {
      charges: r.charges as Row[],
      totalAmount: (r.totalAmount as number | string | null | undefined) ?? null,
      currencyCode: typeof r.currencyCode === 'string' ? r.currencyCode : null,
      multiUom: true,
    };
  return {
    charges: result && typeof result === 'object' ? [r] : [],
    totalAmount: (r.eligibleAmount as number | string | null | undefined) ?? null,
    currencyCode: typeof r.currencyCode === 'string' ? r.currencyCode : null,
    multiUom: false,
  };
}

/**
 * Body for POST /operations/billing/reconciliation/job-charges/execute — always a dry run. The screen never
 * offers a real execution (the development reconciliation was already done; handoff v1.7 §6.2).
 */
export function dryRunRequest(reason: string, jobId?: string | null) {
  return { reason: reason.trim(), jobId: jobId || null, dryRun: true as const };
}

interface ChargeAmounts {
  eligibleQuantity?: unknown;
  eligibleAmount?: unknown;
  reservedQuantity?: unknown;
  reservedAmount?: unknown;
  allocatedQuantity?: unknown;
  allocatedAmount?: unknown;
  availableQuantity?: unknown;
  availableAmount?: unknown;
}

const n = (v: unknown) => (v == null || v === '' ? 0 : Number(v));

/**
 * Available (unbilled) amount and quantity: the server's own value when it sends one (v1.7: preserve server
 * values); otherwise eligible − allocated − reserved, the server's rule.
 */
export function available(c: ChargeAmounts): { quantity: number; amount: number } {
  const has = (v: unknown) => v != null && v !== '';
  return {
    quantity: has(c.availableQuantity)
      ? Number(c.availableQuantity)
      : Math.max(0, n(c.eligibleQuantity) - n(c.allocatedQuantity) - n(c.reservedQuantity)),
    amount: has(c.availableAmount)
      ? Number(c.availableAmount)
      : Math.max(0, n(c.eligibleAmount) - n(c.allocatedAmount) - n(c.reservedAmount)),
  };
}
