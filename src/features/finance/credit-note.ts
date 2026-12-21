import type { FinLine } from './docs-api';

/**
 * Customer credit note rules from CustomerCreditNoteService.cs (BE-006): the disposition types the server
 * accepts, which of them may make the source charges billable again, and the request lines.
 */
export const DISPOSITIONS = [
  { value: 'PriceReduction', label: 'Price reduction' },
  { value: 'ServiceCorrection', label: 'Service correction' },
  { value: 'CommercialCancellation', label: 'Commercial cancellation' },
  { value: 'ErroneousInvoiceRebill', label: 'Invoice issued in error (to be re-billed)' },
  { value: 'TaxOnly', label: 'VAT correction only' },
] as const;

/** "Price reduction" and "VAT only" cannot restore source billability (InvalidRebillDisposition). */
export const canRestore = (disposition: string) =>
  disposition !== 'PriceReduction' && disposition !== 'TaxOnly';

type Row = Record<string, string>;

const qty = (r: Row) => Number((r.quantity ?? '').trim() || 0);

export function creditNoteProblem(reason: string, rows: Row[]): string | false {
  if (!reason.trim()) return 'Give the reason for this credit note.';
  if (rows.some((r) => !Number.isFinite(qty(r)) || qty(r) < 0)) return 'Quantities must be zero or more.';
  if (rows.some((r) => qty(r) > 0 && !(Number(r.unitRate) >= 0)))
    return 'Each credited line needs a rate of zero or more.';
  if (!rows.some((r) => qty(r) > 0)) return 'Credit at least one line (quantity more than zero).';
  return false;
}

/** SalesInvoiceLineInput per credited line, tied to its invoice line; VAT is the invoice line's own. */
export function creditLinesBody(lines: FinLine[], rows: Row[]) {
  return rows
    .filter((r) => qty(r) > 0)
    .map((r) => {
      const l = lines.find((x) => x.id === r.id);
      return {
        serviceId: l?.serviceId ?? null,
        description: l?.description ?? '',
        quantity: qty(r),
        uomCode: l?.uomCode ?? '',
        unitRate: Number(r.unitRate),
        discountAmount: 0,
        vatTypeId: l?.vatTypeId ?? null,
        vatRateId: l?.vatRateId ?? null,
        originalDocumentLineId: r.id ?? null,
      };
    });
}
