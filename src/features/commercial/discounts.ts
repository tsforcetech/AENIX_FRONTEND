import { money } from './commercial-api';

/**
 * Commercial discounts and the server totals block (Dec-21 delta, BE-144/145/146/147/151). Contract:
 * QuotationDto / SalesOrderDto / ContractDto carry subTotal, lineDiscountTotal, documentDiscount,
 * netBeforeVat, vatAmount, grandTotal, hasUnresolvedVat and the document discount; lines carry
 * discountType/Value/Percent/Amount, lineGrossAmount, lineNetAmount and documentDiscountAllocation.
 * The handoff (COMMERCIAL-005) says to show the server figures and never recompute totals or VAT here.
 */

export const DISCOUNT_TYPES = ['Percent', 'Amount'] as const;

export interface ServerTotalsDoc {
  currency: string;
  subTotal?: number | string | null;
  lineDiscountTotal?: number | string | null;
  documentDiscount?: number | string | null;
  documentDiscountType?: string | null;
  documentDiscountValue?: number | string | null;
  documentDiscountPercent?: number | string | null;
  netBeforeVat?: number | string | null;
  vatAmount?: number | string | null;
  grandTotal?: number | string | null;
  hasUnresolvedVat?: boolean | null;
}

const n = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));

/** The response carries the server totals block (older documents or mocks may not). */
export const hasServerTotals = (d: ServerTotalsDoc) =>
  n(d.grandTotal) !== undefined && n(d.netBeforeVat) !== undefined;

export interface TotalRow {
  label: string;
  value: string;
  muted?: boolean;
  total?: boolean;
}

/** "10%" or "AED 50.00" for a document discount. */
export function documentDiscountText(d: ServerTotalsDoc): string | undefined {
  const t = (d.documentDiscountType ?? '').toLowerCase();
  const v = n(d.documentDiscountValue);
  if (t === 'percent' && v !== undefined) return `${v}%`;
  if (t === 'amount' && v !== undefined) return money(v, d.currency);
  const p = n(d.documentDiscountPercent);
  return p ? `${p}%` : undefined;
}

/** Totals panel rows from the server block; discount rows only when there is a discount. */
export function serverTotalRows(d: ServerTotalsDoc): TotalRow[] {
  const cur = d.currency;
  const rows: TotalRow[] = [{ label: 'Sub total', value: money(n(d.subTotal) ?? 0, cur) }];
  const line = n(d.lineDiscountTotal) ?? 0;
  if (line > 0) rows.push({ label: 'Line discounts', value: `− ${money(line, cur)}` });
  const doc = n(d.documentDiscount) ?? 0;
  if (doc > 0) {
    const t = documentDiscountText(d);
    rows.push({ label: `Document discount${t ? ` (${t})` : ''}`, value: `− ${money(doc, cur)}` });
  }
  rows.push({ label: 'Net before VAT', value: money(n(d.netBeforeVat) ?? 0, cur) });
  rows.push(
    d.hasUnresolvedVat
      ? { label: 'VAT', value: 'Not set on some services', muted: true }
      : { label: 'VAT', value: money(n(d.vatAmount) ?? 0, cur) },
  );
  rows.push({
    label: d.hasUnresolvedVat ? `Total (${cur}, VAT incomplete)` : `Total (${cur})`,
    value: money(n(d.grandTotal) ?? 0, cur),
    total: true,
  });
  return rows;
}

export interface DiscountLine {
  discountType?: string | null;
  discountValue?: number | string | null;
  discountPercent?: number | string | null;
  discountAmount?: number | string | null;
  lineGrossAmount?: number | string | null;
  lineNetAmount?: number | string | null;
  documentDiscountAllocation?: number | string | null;
}

/** The line's discount as people read it ("10% · AED 12.50"), or undefined when there is none. */
export function lineDiscountText(l: DiscountLine, currency: string): string | undefined {
  const amount = n(l.discountAmount) ?? 0;
  if (!(amount > 0)) return undefined;
  const pct = (l.discountType ?? '').toLowerCase() === 'percent' ? n(l.discountValue) : n(l.discountPercent);
  return pct ? `${pct}% · ${money(amount, currency)}` : money(amount, currency);
}

/** Problem with a typed discount; undefined when it can be sent (the server re-checks against gross). */
export function discountProblem(type: string, value: string, gross?: number): string | undefined {
  if (!type || value.trim() === '') return undefined;
  const v = Number(value);
  if (!Number.isFinite(v) || v < 0) return 'The discount must be zero or more.';
  if (type === 'Percent' && v > 100) return 'A percentage discount cannot be more than 100.';
  if (type === 'Amount' && gross !== undefined && v > gross)
    return 'The discount cannot be more than the line amount.';
  return undefined;
}

/** discountType/discountValue for a line request (percent/amount fields left empty: no conflict). */
export function discountFields(type: string, value: string): Record<string, unknown> {
  const has = !!type && value.trim() !== '' && Number(value) > 0;
  return {
    discountType: has ? type : null,
    discountValue: has ? Number(value) : null,
    discountPercent: null,
    discountAmount: null,
  };
}

export interface DiscountSuggestion {
  hasSuggestion: boolean;
  hasConflict: boolean;
  suggestedDiscountPercent?: number | string | null;
  suggestedSource?: string | null;
  choices: { source: string; discountPercent: number | string; label: string }[];
}

/** Where a default discount comes from, in plain words. */
export const suggestionSourceLabel = (s: string | null | undefined) =>
  s === 'CustomerCategory' ? "customer category's default" : "customer's default";
