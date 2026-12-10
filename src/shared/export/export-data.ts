/**
 * Client-side export of what a screen shows (FE-INT-07-F). Pure helpers, unit tested.
 * Exports only text the user can already see on the page: nothing is fetched for the file.
 */
export type ExportCell = string | number | null;
export type ExportRows = ExportCell[][];

export interface ExportTable {
  title?: string;
  header: string[];
  rows: ExportCell[][];
}

export interface ExportSheet {
  title: string;
  /** Description line under the title (customer, period…). */
  subtitle?: string;
  /** Header fields as label / value pairs. */
  fields: [string, string][];
  tables: ExportTable[];
}

/** One rectangular grid: title, label/value rows, then each table with its caption and column names. */
export function sheetRows(sheet: ExportSheet): ExportRows {
  const out: ExportRows = [];
  if (sheet.title) out.push([sheet.title]);
  if (sheet.subtitle) out.push([sheet.subtitle]);
  if (sheet.fields.length) {
    if (out.length) out.push([]);
    for (const [label, value] of sheet.fields) out.push([label, value]);
  }
  for (const t of sheet.tables) {
    if (out.length) out.push([]);
    if (t.title) out.push([t.title]);
    out.push(t.header);
    for (const r of t.rows) out.push(r);
  }
  return out;
}

/** Characters that make a spreadsheet treat a cell as a formula (CSV injection). */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutralises a text that a spreadsheet would run as a formula. Numbers stay numbers. */
export function guardFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

export function csvCell(value: ExportCell | undefined): string {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const v = guardFormula(value);
  return /[",\r\n]/.test(v) || v !== v.trim() ? `"${v.replace(/"/g, '""')}"` : v;
}

/** UTF-8 CSV with a byte-order mark so spreadsheet apps read Arabic text and currency symbols correctly. */
export function toCsv(rows: ExportRows): string {
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

/**
 * A plain amount or count shown on screen ("1,234.50", "-12", "AED 1,200.00" stays text) becomes a number
 * in Excel so it can be summed; anything else stays text.
 */
export function asNumber(text: string): number | undefined {
  const t = text.trim();
  if (!/^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/.test(t)) return undefined;
  // Keep codes with leading zeros ("00123") as text.
  if (/^-?0\d/.test(t)) return undefined;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** `<DocNumber or screen>-<yyyymmdd>.<ext>`, safe for every operating system. */
export function exportFileName(base: string | null | undefined, ext: string, date = new Date()): string {
  const stem =
    String(base ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '')
      .slice(0, 80) || 'export';
  const safe = RESERVED.test(stem) ? 'export' : stem;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${safe}-${y}${m}${d}.${ext.replace(/^\./, '')}`;
}
