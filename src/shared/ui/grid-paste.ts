import type { ComboOption } from './Combobox';

/**
 * UX-008-A paste from a spreadsheet into an editing grid. Excel / Google Sheets / Numbers put the
 * copied cells on the clipboard as tab-separated text, one line per row; a cell holding a tab, a
 * line break or a quote is wrapped in quotes with inner quotes doubled.
 */
export function parseClipboardGrid(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atCellStart = true;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"' && atCellStart) {
      quoted = true;
      atCellStart = false;
    } else if (ch === '\t') {
      row.push(cell);
      cell = '';
      atCellStart = true;
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atCellStart = true;
    } else {
      cell += ch;
      atCellStart = false;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  // Drop blank lines (a trailing newline, empty rows at the end of a selection).
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

/** True when pasted text is more than one cell (so the grid takes over the paste). */
export function isMultiCell(text: string): boolean {
  const g = parseClipboardGrid(text);
  return g.length > 1 || (g[0]?.length ?? 0) > 1;
}

/**
 * A spreadsheet number as the plain decimal the forms keep: "1,234.50" → "1234.50",
 * "AED 1 200" → "1200", "(12.5)" → "-12.5", "12%" → "12". Text that is not a number is kept as typed
 * so the form's own check can point at it.
 */
export function parseNumber(raw: string): string {
  const t = raw.trim();
  if (!t) return '';
  let s = t.replace(/[\s\u00a0]/g, '').replace(/^[A-Za-z]{3}|[A-Za-z]{3}$/g, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/%$/, '').replace(/,/g, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return t;
  const n = s.replace(/\.$/, '');
  return negative ? `-${n}` : n;
}

/** The option a pasted cell means: its value, its exact label, or the code before " · " in the label. */
export function matchOption(raw: string, options: readonly ComboOption[]): string | undefined {
  const t = raw.trim().toLowerCase();
  if (!t) return undefined;
  const code = (o: ComboOption) => o.label.split(' · ')[0]!.trim().toLowerCase();
  const name = (o: ComboOption) => o.label.split(' · ').slice(1).join(' · ').trim().toLowerCase();
  return (
    options.find((o) => o.value.toLowerCase() === t) ??
    options.find((o) => o.label.toLowerCase() === t) ??
    options.find((o) => code(o) === t) ??
    options.find((o) => name(o) === t) ??
    options.find((o) => o.label.toLowerCase().startsWith(t))
  )?.value;
}

export interface PasteField<R> {
  key: string;
  kind: 'text' | 'number' | 'pick' | 'date';
  options?: readonly ComboOption[];
  /** Write the parsed value into a row (a pick column gets the matched option value). */
  set: (row: R, value: string) => R;
}

/**
 * Fill `cells` into `rows` from line `start`, column `startField` onward: across the editable fields,
 * then down, adding rows (from `blank`) as needed. Cells beyond the last editable field are ignored,
 * and a pick cell that matches no option is left unchanged. Returns the new rows and how many lines
 * were filled.
 */
export function pasteIntoRows<R>(
  rows: readonly R[],
  start: number,
  startField: string,
  cells: string[][],
  fields: readonly PasteField<R>[],
  blank: () => R,
): { rows: R[]; count: number } {
  const from = Math.max(
    0,
    fields.findIndex((f) => f.key === startField),
  );
  const out = [...rows];
  cells.forEach((line, i) => {
    const at = start + i;
    let row = out[at] ?? blank();
    line.forEach((raw, j) => {
      const f = fields[from + j];
      if (!f) return;
      if (f.kind === 'pick') {
        const v = matchOption(raw, f.options ?? []);
        if (v !== undefined) row = f.set(row, v);
      } else row = f.set(row, f.kind === 'number' ? parseNumber(raw) : raw.trim());
    });
    out[at] = row;
  });
  return { rows: out, count: cells.length };
}

/** "Pasted 1 row" / "Pasted 5 rows". */
export const pastedTitle = (n: number) => `Pasted ${n} ${n === 1 ? 'row' : 'rows'}`;
