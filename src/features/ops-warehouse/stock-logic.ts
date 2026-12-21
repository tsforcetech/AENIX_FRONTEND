/**
 * Pure helpers for warehouse products and stock (DELTA-1221: BE-168..177, BE-184).
 *
 * Pack levels and multi-level quantities are the server's (`ProductMaster.packLevels`,
 * `levelQuantities`, `displayQuantity`, `palletEquivalent`). Nothing here converts quantities between
 * units: the browser only builds the request (`ProductPackLevelInput[]`), checks what the user typed
 * before sending, and adds up server values for totals.
 */

/** ProductPackLevel (contract). `conversionFactorToBase` is computed by the server. */
export interface PackLevel {
  id?: string;
  level: number | string;
  levelType: string;
  uomCode: string;
  quantityPerParentLevel: number | string;
  conversionFactorToBase?: number | string;
  barcode?: string | null;
  netWeightKg?: number | string | null;
  grossWeightKg?: number | string | null;
  lengthCm?: number | string | null;
  widthCm?: number | string | null;
  heightCm?: number | string | null;
  cbm?: number | string | null;
  isActive?: boolean;
}

/** One level as typed in the item form (all text, empty = not set). */
export interface LevelForm {
  uomCode: string;
  /** Base units per case (case level) or units of the level below per pallet (pallet level). */
  perParent: string;
  barcode: string;
  netWeightKg: string;
  grossWeightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  cbm: string;
}

export const blankLevel = (): LevelForm => ({
  uomCode: '',
  perParent: '',
  barcode: '',
  netWeightKg: '',
  grossWeightKg: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  cbm: '',
});

export interface PackForm {
  base: LevelForm;
  case: LevelForm;
  pallet: LevelForm;
}

const up = (s: string | null | undefined) => (s ?? '').trim().toUpperCase();
const num = (s: string) => (s.trim() === '' ? null : Number(s));
const str = (v: unknown) => (v == null ? '' : String(v));

/** The form state for an item's saved pack levels (Base / Case / Pallet). */
export function packFormFrom(levels: readonly PackLevel[] | null | undefined, baseUom: string): PackForm {
  const at = (n: number) => (levels ?? []).find((l) => Number(l.level) === n && l.isActive !== false);
  const toForm = (l: PackLevel | undefined): LevelForm =>
    l
      ? {
          uomCode: up(l.uomCode),
          perParent: Number(l.level) === 1 ? '' : str(l.quantityPerParentLevel),
          barcode: str(l.barcode),
          netWeightKg: str(l.netWeightKg),
          grossWeightKg: str(l.grossWeightKg),
          lengthCm: str(l.lengthCm),
          widthCm: str(l.widthCm),
          heightCm: str(l.heightCm),
          cbm: str(l.cbm),
        }
      : blankLevel();
  const base = toForm(at(1));
  return {
    base: { ...base, uomCode: up(baseUom) || base.uomCode },
    case: toForm(at(2)),
    pallet: toForm(at(3)),
  };
}

const measures = (f: LevelForm) => ({
  barcode: f.barcode.trim() || null,
  netWeightKg: num(f.netWeightKg),
  grossWeightKg: num(f.grossWeightKg),
  lengthCm: num(f.lengthCm),
  widthCm: num(f.widthCm),
  heightCm: num(f.heightCm),
  cbm: num(f.cbm),
});

/** `packLevels[]` for POST/PUT /masters/products (ProductPackLevelInput). Base is always level 1. */
export function packLevelsToSave(baseUom: string, f: PackForm): PackLevel[] {
  const out: PackLevel[] = [
    { level: 1, levelType: 'Base', uomCode: up(baseUom), quantityPerParentLevel: 1, ...measures(f.base) },
  ];
  if (up(f.case.uomCode))
    out.push({
      level: 2,
      levelType: 'Case',
      uomCode: up(f.case.uomCode),
      quantityPerParentLevel: Number(f.case.perParent),
      ...measures(f.case),
    });
  if (up(f.pallet.uomCode))
    out.push({
      level: 3,
      levelType: 'Pallet',
      uomCode: up(f.pallet.uomCode),
      quantityPerParentLevel: Number(f.pallet.perParent),
      ...measures(f.pallet),
    });
  return out;
}

/** Problems with the pack levels as typed, worded for the form; empty when fine (server re-checks). */
export function packFormProblems(baseUom: string, f: PackForm): string[] {
  const errs: string[] = [];
  const base = up(baseUom);
  const caseUom = up(f.case.uomCode);
  const palletUom = up(f.pallet.uomCode);
  if (caseUom && caseUom === base) errs.push('The case unit must differ from the base unit.');
  if (palletUom && (palletUom === base || palletUom === caseUom))
    errs.push('The pallet unit must differ from the other units.');
  const positive = (v: string) => v.trim() !== '' && Number(v) > 0;
  if (caseUom && !positive(f.case.perParent))
    errs.push(`Enter how many ${base || 'base units'} one ${caseUom} holds.`);
  if (palletUom && !positive(f.pallet.perParent))
    errs.push(`Enter how many ${caseUom || base || 'units'} one ${palletUom} holds.`);
  const named = [
    ['base unit', f.base],
    ['case', f.case],
    ['pallet', f.pallet],
  ] as const;
  for (const [name, l] of named) {
    const vals = [l.netWeightKg, l.grossWeightKg, l.lengthCm, l.widthCm, l.heightCm, l.cbm];
    if (vals.some((v) => v.trim() !== '' && !(Number(v) >= 0)))
      errs.push(`Weights and sizes of the ${name} must be zero or more.`);
    else if (
      l.netWeightKg.trim() &&
      l.grossWeightKg.trim() &&
      Number(l.grossWeightKg) < Number(l.netWeightKg)
    )
      errs.push(`The gross weight of the ${name} cannot be less than its net weight.`);
  }
  return errs;
}

/** Active levels largest first, e.g. "1 PLT = 40 CTN · 1 CTN = 24 PCS"; "" with only the base unit. */
export function packSummary(levels: readonly PackLevel[] | null | undefined): string {
  const act = (levels ?? [])
    .filter((l) => l.isActive !== false)
    .sort((a, b) => Number(b.level) - Number(a.level));
  if (act.length <= 1) return '';
  const out: string[] = [];
  for (let i = 0; i < act.length - 1; i++) {
    const a = act[i]!;
    const b = act[i + 1]!;
    out.push(`1 ${up(a.uomCode)} = ${fmt(a.quantityPerParentLevel)} ${up(b.uomCode)}`);
  }
  return out.join(' · ');
}

export const fmt = (v: unknown) =>
  v == null || v === '' ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 4 });

/** Sum of a numeric field (server values may arrive as strings). */
export const sumOf = <T>(rows: readonly T[], pick: (r: T) => unknown) =>
  rows.reduce((s, r) => s + (Number(pick(r)) || 0), 0);

/**
 * Pallet total of server `palletEquivalent` values; null when none of the rows has a pallet level
 * (the server returns null rather than inventing a pallet).
 */
export function palletTotal(rows: readonly { palletEquivalent?: unknown }[]): number | null {
  let any = false;
  let total = 0;
  for (const r of rows) {
    if (r.palletEquivalent == null || r.palletEquivalent === '') continue;
    any = true;
    total += Number(r.palletEquivalent) || 0;
  }
  return any ? Math.round(total * 1e4) / 1e4 : null;
}

/** Whole days from `today` to an ISO date (negative when already past). */
export function daysUntil(date: string | null | undefined, today = new Date()): number | null {
  if (!date) return null;
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Math.round((Date.UTC(y, m - 1, d) - t) / 86_400_000);
}

/** Production / expiry check before sending (the server requires expiry strictly after production). */
export function lotDateProblem(
  production: string | undefined,
  expiry: string | undefined,
): string | undefined {
  if (production && expiry && expiry.slice(0, 10) <= production.slice(0, 10))
    return 'The expiry date must be after the production date.';
  return undefined;
}

/** A production date range on an outbound line must run forwards. */
export function rangeProblem(from: string | undefined, to: string | undefined): string | undefined {
  if (from && to && from.slice(0, 10) > to.slice(0, 10))
    return '“Produced from” must be on or before “produced to”.';
  return undefined;
}

export interface PalletSplit {
  grnLineId: string;
  palletCode: string;
  quantity: string;
}

/**
 * Pallet splits on GRN verification (BE-174): the pallets of a line must add up to the counted
 * quantity, and a pallet code may appear only once. Returns a message per GRN line id.
 */
export function palletSplitProblems(
  counted: Record<string, number>,
  splits: readonly PalletSplit[],
): Record<string, string> {
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  const byLine = new Map<string, number>();
  for (const s of splits) {
    if (!s.grnLineId) continue;
    const code = up(s.palletCode);
    if (!code) out[s.grnLineId] = 'Every pallet needs a pallet code.';
    else if (seen.has(code)) out[s.grnLineId] = `Pallet ${code} is listed twice.`;
    seen.add(code);
    const q = Number(s.quantity);
    if (!(q > 0)) out[s.grnLineId] ??= 'Every pallet needs a quantity above zero.';
    byLine.set(s.grnLineId, (byLine.get(s.grnLineId) ?? 0) + (q > 0 ? q : 0));
  }
  for (const [line, total] of byLine) {
    if (out[line]) continue;
    const want = counted[line] ?? 0;
    if (Math.abs(total - want) > 1e-9)
      out[line] = `The pallets add up to ${fmt(total)}; the counted quantity is ${fmt(want)}.`;
  }
  return out;
}

/** Age bands as the server names them, in display order; anything else is listed after. */
export function bucketOrder(buckets: readonly string[]): string[] {
  const days = (b: string) => {
    if (/unknown/i.test(b)) return Number.MAX_SAFE_INTEGER;
    const m = /(\d+)/.exec(b);
    return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER - 1;
  };
  return [...new Set(buckets)].sort((a, b) => days(a) - days(b) || a.localeCompare(b));
}

/** "FirstReceipt: 31-60 Days" → "31-60 days" (lots received over several GRNs are aged from the first). */
export const bucketLabel = (b: string | null | undefined) =>
  (b || 'Unknown').replace(/^FirstReceipt:\s*/i, '').replace(/Days$/, 'days');

/** Rows grouped by age band (server `ageBucket`) with lot counts and on-hand totals. */
export function ageingSummary<T extends { ageBucket: string; physicalOnHand: unknown }>(rows: readonly T[]) {
  const m = new Map<string, { bucket: string; lots: number; onHand: number }>();
  for (const r of rows) {
    const b = bucketLabel(r.ageBucket);
    const e = m.get(b) ?? { bucket: b, lots: 0, onHand: 0 };
    e.lots += 1;
    e.onHand += Number(r.physicalOnHand) || 0;
    m.set(b, e);
  }
  return bucketOrder([...m.keys()]).map((b) => m.get(b)!);
}

/** "MSKU1234567, TGHU7654321" → ["MSKU1234567", "TGHU7654321"] (trimmed, upper-case, no blanks/dupes). */
export function containerList(v: string): string[] {
  return [
    ...new Set(
      v
        .split(/[,;\n]/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    ),
  ];
}

/** `containerNumbersJson` from a GRN header → readable list. */
export function containersFromJson(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) return '';
  try {
    const a = JSON.parse(v) as unknown;
    return Array.isArray(a) ? a.map(String).join(', ') : v;
  } catch {
    return v;
  }
}
