import type { ComboOption } from '@/shared/ui/Combobox';
import { useLookup } from '@/features/master-data/master-api';
import type { GridCol, GridValue } from '@/features/ops-shared/LineGrid';
import { lotDateProblem, rangeProblem } from './stock-logic';

/**
 * Extra line columns for warehouse documents (DELTA-1221):
 *   BE-171 production dates, BE-172 origin / HS code per lot, BE-174 pallet reference,
 *   BE-176 container reference, BE-177 measured weights / CBM with an override reason.
 * Every field here is on the contract line request it is used with.
 */

export function useCountryOptions(): ComboOption[] {
  const q = useLookup('countries', 'isoAlpha2', true);
  return (q.data?.options ?? []).filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label }));
}

export const originCols = (countries: ComboOption[]): GridCol[] => [
  { key: 'originCountryCode', label: 'Origin', kind: 'pick', options: countries, minWidth: '9rem' },
  { key: 'hsCode', label: 'HS code', minWidth: '7rem' },
];

/** Measured weights and CBM; a reason marks them as overriding the item's own weights. */
export const measureCols: GridCol[] = [
  { key: 'netWeightKg', label: 'Net kg', kind: 'number', minWidth: '6rem' },
  { key: 'grossWeightKg', label: 'Gross kg', kind: 'number', minWidth: '6rem' },
  { key: 'packagingWeightKg', label: 'Packing kg', kind: 'number', minWidth: '6rem' },
  { key: 'volumeCbm', label: 'CBM', kind: 'number', minWidth: '6rem' },
  {
    key: 'measurementOverrideReason',
    label: 'Override reason',
    minWidth: '10rem',
    hint: 'Fill in to use these figures instead of the weights worked out from the item.',
  },
];

export const blankMeasures: GridValue = {
  netWeightKg: '',
  grossWeightKg: '',
  packagingWeightKg: '',
  volumeCbm: '',
  measurementOverrideReason: '',
};

/** Request extras for a line with measure columns (the override flag follows the reason). */
export const measureExtras = (r: GridValue) => ({
  isMeasurementOverridden: !!r.measurementOverrideReason?.trim(),
});

/** Per-line message for weights that cannot be right (the server re-checks). */
export function measureProblem(r: GridValue): string | undefined {
  const keys = ['netWeightKg', 'grossWeightKg', 'packagingWeightKg', 'volumeCbm'];
  if (keys.some((k) => r[k]?.trim() && !(Number(r[k]) >= 0))) return 'Weights and CBM cannot be negative.';
  if (r.netWeightKg?.trim() && r.grossWeightKg?.trim() && Number(r.grossWeightKg) < Number(r.netWeightKg))
    return 'Gross weight cannot be less than net weight.';
  return undefined;
}

/** Adds date and measurement problems to the per-line errors. */
export function lineProblems(
  rows: GridValue[],
  errs: Record<number, string>,
  dates: { production?: string; expiry?: string; from?: string; to?: string },
  measures: boolean,
) {
  rows.forEach((r, i) => {
    if (errs[i]) return;
    const msg =
      (dates.production && dates.expiry ? lotDateProblem(r[dates.production], r[dates.expiry]) : undefined) ??
      (dates.from && dates.to ? rangeProblem(r[dates.from], r[dates.to]) : undefined) ??
      (measures ? measureProblem(r) : undefined);
    if (msg) errs[i] = msg;
  });
  return errs;
}
