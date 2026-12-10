import type { ExportCell, ExportSheet, ExportTable } from './export-data';

/**
 * Reads what a screen shows into an export sheet: the page title, label/value pairs (<dl>) and tables.
 * Only rendered text is read, so fields the user cannot see are never exported. Buttons, menus, dialogs,
 * navigation and anything marked `data-export-ignore` are skipped.
 */
const SKIP =
  'button,nav,dialog,svg,script,style,template,[hidden],[role="menu"],[data-export-ignore],[data-print-only]';

export function visibleText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element)) return '';
  if (node.matches(SKIP)) return '';
  if (node instanceof HTMLInputElement) {
    if (node.type === 'checkbox' || node.type === 'radio') return node.checked ? 'Yes' : 'No';
    if (node.type === 'hidden' || node.type === 'file') return '';
    return node.value;
  }
  if (node instanceof HTMLTextAreaElement) return node.value;
  if (node instanceof HTMLSelectElement) return node.selectedOptions[0]?.text ?? '';
  let out = '';
  for (const child of Array.from(node.childNodes)) {
    const t = visibleText(child);
    if (!t) continue;
    // Separate elements read as separate words (cells often stack a name over a code).
    out += out && child instanceof Element ? ` ${t}` : t;
  }
  return out;
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const skipped = (el: Element) => !!el.closest(SKIP);

export function scrapeTable(table: HTMLTableElement): ExportTable {
  const caption = clean(
    table.caption ? (table.caption.textContent ?? '') : (table.getAttribute('aria-label') ?? ''),
  );
  const headRow = table.tHead?.rows[0];
  const headCells = headRow ? Array.from(headRow.cells) : [];
  // Columns without a visible name (row actions such as Print) are left out.
  const keep = headCells.map((c) => !c.hasAttribute('data-export-ignore') && clean(visibleText(c)) !== '');
  const header = headCells.filter((_, i) => keep[i]).map((c) => clean(visibleText(c)));
  const rows: ExportCell[][] = [];
  const bodies = [...Array.from(table.tBodies), ...(table.tFoot ? [table.tFoot] : [])];
  for (const body of bodies) {
    for (const tr of Array.from(body.rows)) {
      if (skipped(tr)) continue;
      const cells = Array.from(tr.cells);
      const values = headCells.length
        ? cells.filter((_, i) => keep[i] ?? true).map((c) => clean(visibleText(c)))
        : cells.map((c) => clean(visibleText(c)));
      if (values.some((v) => v !== '')) rows.push(values);
    }
  }
  return { title: caption || undefined, header, rows };
}

export function scrapePage(root: Element, fallbackTitle = ''): ExportSheet {
  const h1 = root.querySelector('h1');
  const title = clean(h1 ? visibleText(h1) : '') || fallbackTitle;
  // The page header's description line (customer, period…) under the title.
  const header = h1?.closest('header');
  const subtitle = header
    ? Array.from(header.querySelectorAll('p'))
        .filter((p) => !skipped(p))
        .map((p) => clean(visibleText(p)))
        .filter(Boolean)
        .join(' · ')
    : '';
  const fields: [string, string][] = [];
  for (const dl of Array.from(root.querySelectorAll('dl'))) {
    if (skipped(dl)) continue;
    for (const dt of Array.from(dl.querySelectorAll('dt'))) {
      if (skipped(dt)) continue;
      let dd = dt.nextElementSibling;
      while (dd && dd.tagName !== 'DD') dd = dd.nextElementSibling;
      const label = clean(visibleText(dt));
      if (label) fields.push([label, dd ? clean(visibleText(dd)) : '']);
    }
  }
  const tables = Array.from(root.querySelectorAll('table'))
    .filter((t) => !skipped(t))
    .map(scrapeTable)
    .filter((t) => t.rows.length > 0 || t.header.length > 0);
  return { title, subtitle: subtitle || undefined, fields, tables };
}
