/**
 * Shared rules for changing the lines of a saved transaction (FE-INT-07-G).
 *
 * Every line table offers the same two actions — Edit (pencil) and Remove (bin). Whether each one is
 * shown, offered disabled with an explanation, or enabled is decided here so every screen behaves the
 * same way. The server stays the authority: these gates only decide what the screen offers.
 */

/** hidden: not offered at all; disabled: shown with the reason; enabled: ready to use. */
export type LineGate =
  { show: false } | { show: true; enabled: true } | { show: true; enabled: false; reason: string };

export interface GateInput {
  /** The user holds the update permission for this document. */
  permitted: boolean;
  /** The document status still allows line changes (e.g. Draft). */
  statusAllows: boolean;
  /** The API offers this operation; false shows the action disabled with `unsupportedReason`. */
  supported?: boolean;
  unsupportedReason?: string;
  /** This particular line cannot be changed (e.g. completed, copied from a quotation). */
  lockedReason?: string;
}

export const HIDDEN: LineGate = { show: false };
export const ENABLED: LineGate = { show: true, enabled: true };
export const disabledGate = (reason: string): LineGate => ({ show: true, enabled: false, reason });

export function lineGate(i: GateInput): LineGate {
  if (!i.permitted || !i.statusAllows) return HIDDEN;
  if (i.supported === false) return disabledGate(i.unsupportedReason ?? 'This change is not available yet.');
  if (i.lockedReason) return disabledGate(i.lockedReason);
  return ENABLED;
}

/** Remove is blocked when the document would fall below its minimum number of lines. */
export function withMinimum(gate: LineGate, count: number, min: number, reason: string): LineGate {
  if (!gate.show || !gate.enabled) return gate;
  return count <= min ? disabledGate(reason) : gate;
}

const clean = (name: string) => name.replace(/\s+/g, ' ').trim() || 'line';

export const editLineLabel = (n: number, name: string) => `Edit line ${n} – ${clean(name)}`;
export const removeLineLabel = (n: number, name: string) => `Remove line ${n} – ${clean(name)}`;
export const removeQuestion = (name: string, noun: string) => `Remove ${clean(name)} from this ${noun}?`;

export function replaceAt<T>(list: readonly T[], index: number, item: T): T[] {
  if (index < 0 || index >= list.length) throw new RangeError(`No line ${index + 1}`);
  return list.map((x, i) => (i === index ? item : x));
}

export function removeAt<T>(list: readonly T[], index: number): T[] {
  if (index < 0 || index >= list.length) throw new RangeError(`No line ${index + 1}`);
  return list.filter((_, i) => i !== index);
}

/** Per-line errors keyed by the full-list index → keyed by the edited line only (index 0). */
export function errorsForLine(errors: Record<number, string>, index: number): Record<number, string> {
  return errors[index] ? { 0: errors[index] } : {};
}

/** A priced commercial line as list and detail DTOs return it. */
export interface PricedLineLike {
  isUnpriced?: boolean | null;
  rateSourceType?: string | null;
}

export const isUnpricedLine = (l: PricedLineLike) => !!l.isUnpriced || l.rateSourceType === 'UnpricedDraft';

export type PriceState =
  | { kind: 'priced' }
  | { kind: 'partly'; priced: number; count: number }
  | { kind: 'none'; count: number }
  | { kind: 'empty' }
  /** The response carries no lines, so it cannot tell — show the total as given. */
  | { kind: 'unknown' };

/** Whether a document's total can be shown as a real total (every line priced). */
export function priceState(lines: readonly PricedLineLike[] | null | undefined): PriceState {
  if (!Array.isArray(lines)) return { kind: 'unknown' };
  if (!lines.length) return { kind: 'empty' };
  const unpriced = lines.filter(isUnpricedLine).length;
  if (!unpriced) return { kind: 'priced' };
  if (unpriced === lines.length) return { kind: 'none', count: lines.length };
  return { kind: 'partly', priced: lines.length - unpriced, count: lines.length };
}
