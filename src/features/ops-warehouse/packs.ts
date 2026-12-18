/**
 * Pack levels (pieces → cases → pallets) built from the per-item UOM conversions
 * (`GET /api/v1/master/uom-conversions`, `UomConversionMaster`).
 *
 * The server converts a document quantity with ONE direct conversion from the entered unit to the
 * item's base unit (`ConvertToBaseUomAsync`, WarehouseService.cs): `baseQty = sourceQty × factor`
 * for `fromUomCode = entered unit`, `toUomCode = base unit`. It does not chain conversions, so every
 * pack level is saved as its own direct conversion to the base unit (a pallet of 40 cases of 24
 * pieces is saved as PLT → PCS = 960). The storage billing snapshot reads PLT/PALLET the same way.
 *
 * Until BE-168/BE-169 the server returns stock in the base unit only; the split below is display.
 */
export interface UomConversion {
  id?: string;
  productId?: string | null;
  fromUomCode: string;
  toUomCode: string;
  factor: number | string;
  isActive?: boolean;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface PackLevel {
  uom: string;
  /** Base units in one of this unit. */
  perBase: number;
}

const up = (s: string) => s.trim().toUpperCase();

/** All pack levels of one item, largest first; the base unit is always the last level. */
export function packLevels(
  productId: string,
  baseUom: string,
  conversions: readonly UomConversion[] | undefined,
  today = new Date().toISOString().slice(0, 10),
): PackLevel[] {
  const base = up(baseUom);
  const found = new Map<string, { perBase: number; specific: boolean }>();
  for (const c of conversions ?? []) {
    if (c.isActive === false) continue;
    if (c.productId && c.productId !== productId) continue;
    if (c.validFrom && c.validFrom.slice(0, 10) > today) continue;
    if (c.validTo && c.validTo.slice(0, 10) < today) continue;
    const f = Number(c.factor);
    if (!(f > 0)) continue;
    const from = up(c.fromUomCode);
    const to = up(c.toUomCode);
    let uom: string | undefined;
    let perBase = 0;
    if (to === base && from !== base) {
      uom = from;
      perBase = f;
    } else if (from === base && to !== base) {
      uom = to;
      perBase = 1 / f;
    }
    if (!uom || perBase <= 1) continue;
    const specific = !!c.productId;
    const prev = found.get(uom);
    // An item-specific conversion wins over a company-wide one (as on the server).
    if (!prev || (specific && !prev.specific)) found.set(uom, { perBase: round(perBase), specific });
  }
  return [
    ...[...found.entries()]
      .map(([uom, v]) => ({ uom, perBase: v.perBase }))
      .sort((a, b) => b.perBase - a.perBase),
    { uom: base, perBase: 1 },
  ];
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export interface QtyPart {
  uom: string;
  n: number;
}

/** Split a base quantity into whole larger units and a remainder in the base unit. */
export function splitQty(baseQty: number, levels: readonly PackLevel[]): QtyPart[] {
  const q = Number(baseQty) || 0;
  if (levels.length <= 1) return [{ uom: levels[0]?.uom ?? '', n: round(q) }];
  const parts: QtyPart[] = [];
  let rest = Math.abs(q);
  for (const l of levels.slice(0, -1)) {
    const n = Math.floor(round(rest / l.perBase));
    if (n > 0) {
      parts.push({ uom: l.uom, n });
      rest = round(rest - n * l.perBase);
    }
  }
  const base = levels[levels.length - 1]?.uom ?? '';
  if (rest > 0 || parts.length === 0) parts.push({ uom: base, n: round(rest) });
  return q < 0 ? parts.map((p) => ({ ...p, n: -p.n })) : parts;
}

const num = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });

/** "12 PLT + 35 CTN + 4 PCS" */
export const formatParts = (parts: readonly QtyPart[]) =>
  parts.map((p) => `${num(p.n)} ${p.uom}`).join(' + ');

export const formatSplit = (baseQty: number, levels: readonly PackLevel[]) =>
  formatParts(splitQty(baseQty, levels));

/** "1 PLT = 40 CTN · 1 CTN = 24 PCS", or "" when the item has only its base unit. */
export function packSummary(levels: readonly PackLevel[]): string {
  if (levels.length <= 1) return '';
  const out: string[] = [];
  for (let i = 0; i < levels.length - 1; i++) {
    const a = levels[i];
    const b = levels[i + 1];
    if (!a || !b) continue;
    out.push(`1 ${a.uom} = ${num(round(a.perBase / b.perBase))} ${b.uom}`);
  }
  return out.join(' · ');
}

export const PALLET_UOMS = ['PLT', 'PALLET'];

/** Pallets the base quantity fills (decimal), or null when the item has no pallet level. */
export function palletEquivalent(baseQty: number, levels: readonly PackLevel[]): number | null {
  const p = levels.find((l) => PALLET_UOMS.includes(l.uom));
  return p ? round((Number(baseQty) || 0) / p.perBase) : null;
}

export interface PackInput {
  /** Middle level, e.g. CTN, and how many base units one holds. */
  caseUom?: string;
  perCase?: number;
  /** Top level, e.g. PLT, and how many middle units (or base units without a middle level) one holds. */
  palletUom?: string;
  perPallet?: number;
}

/** The direct-to-base conversions to save for a new item's pack levels. */
export function conversionsToSave(
  baseUom: string,
  p: PackInput,
): { fromUomCode: string; toUomCode: string; factor: number }[] {
  const base = up(baseUom);
  const out: { fromUomCode: string; toUomCode: string; factor: number }[] = [];
  const caseUom = p.caseUom ? up(p.caseUom) : '';
  const perCase = Number(p.perCase) || 0;
  if (caseUom && perCase > 0) out.push({ fromUomCode: caseUom, toUomCode: base, factor: perCase });
  const palletUom = p.palletUom ? up(p.palletUom) : '';
  const perPallet = Number(p.perPallet) || 0;
  if (palletUom && perPallet > 0)
    out.push({
      fromUomCode: palletUom,
      toUomCode: base,
      factor: round(caseUom && perCase > 0 ? perPallet * perCase : perPallet),
    });
  return out;
}

/** Problems with a pack definition, worded for the form; empty when it is fine. */
export function packProblems(baseUom: string, p: PackInput): string[] {
  const base = up(baseUom || '');
  const errs: string[] = [];
  const caseUom = p.caseUom ? up(p.caseUom) : '';
  const palletUom = p.palletUom ? up(p.palletUom) : '';
  if (caseUom && caseUom === base) errs.push('The case unit must differ from the base unit.');
  if (palletUom && (palletUom === base || palletUom === caseUom))
    errs.push('The pallet unit must differ from the other units.');
  const whole = (v: number | undefined) => v != null && Number.isInteger(Number(v)) && Number(v) > 1;
  if (caseUom && !whole(p.perCase))
    errs.push(`Enter how many ${base || 'base units'} one ${caseUom} holds (2 or more).`);
  if (palletUom && !whole(p.perPallet))
    errs.push(`Enter how many ${caseUom || base || 'units'} one ${palletUom} holds (2 or more).`);
  return errs;
}

/** Whole days from `today` to an ISO date (negative when already past). */
export function daysUntil(date: string | null | undefined, today = new Date()): number | null {
  if (!date) return null;
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return Math.round((Date.UTC(y, m - 1, d) - t) / 86_400_000);
}
