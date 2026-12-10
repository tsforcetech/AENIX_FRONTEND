import { saveBlob } from '@/features/documents/files';
import { asNumber, exportFileName, guardFormula, toCsv, type ExportRows } from './export-data';

export type ExportFormat = 'csv' | 'xlsx';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Excel workbook from rows; the writer library is loaded only when someone exports (not in the main bundle). */
export async function toXlsxBlob(rows: ExportRows, sheet = 'Export'): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const width = Math.max(1, ...rows.map((r) => r.length));
  const data = rows.map((r) =>
    Array.from({ length: width }, (_, i) => {
      const v = r[i];
      if (v == null || v === '') return null;
      if (typeof v === 'number') return v;
      const n = asNumber(v);
      return n !== undefined ? n : guardFormula(v);
    }),
  );
  const blob = await writeXlsxFile(data, {
    sheet: sheet.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Export',
    columns: Array.from({ length: width }, (_, i) => ({ width: i === 0 ? 28 : 20 })),
  }).toBlob();
  return new Blob([blob], { type: XLSX_TYPE });
}

/** Saves rows as CSV or Excel under `<name>-<yyyymmdd>.<ext>`. */
export async function downloadRows(rows: ExportRows, format: ExportFormat, name: string): Promise<void> {
  const file = exportFileName(name, format);
  if (format === 'csv') {
    saveBlob(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), file);
    return;
  }
  saveBlob(await toXlsxBlob(rows, name), file);
}
