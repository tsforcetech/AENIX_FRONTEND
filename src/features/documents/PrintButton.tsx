import { ChevronDown, FileDown, Printer } from 'lucide-react';
import { useState } from 'react';
import { downloadRows } from '@/shared/export/download';
import { exportFileName, sheetRows } from '@/shared/export/export-data';
import { printPage } from '@/shared/export/print';
import { scrapePage } from '@/shared/export/scrape';
import { Button } from '@/shared/ui/Button';
import { MenuButton, type MenuItem } from '@/shared/ui/MenuButton';
import { IconAction } from '@/shared/ui/RowActions';
import { useToast } from '@/shared/ui/Toast';
import { docMessage, fetchFile, PERM, useDocCan } from './documents-api';
import { saveBlob, sanitizeFileName } from './files';
import { GenerateDocumentDialog } from './GenerateDocumentDialog';
import { useQuickPrint } from './quick-print';

/**
 * Print everywhere (FE-INT-07-F). Document type codes are the renderer's (DocumentSourceResolver.cs:87-190);
 * the host passes the record id that resolver reads. The server is the authority: these checks only hide
 * actions the user's permissions would refuse (DocumentEndpoints.cs RequireInternalPermAsync; financial
 * types also need documents.financial_report.print, DocumentGenerationAndExportService.cs:27-31,1019).
 */
export const FINANCIAL_DOCUMENT_TYPES: ReadonlySet<string> = new Set([
  'TRIAL_BALANCE',
  'PROFIT_LOSS',
  'BALANCE_SHEET',
  'JOURNAL_VOUCHER',
  'VAT_REGISTER',
  'BANK_RECONCILIATION',
  'FX_REVALUATION',
  'FINANCIAL_CLOSING',
  'CONTRA_VOUCHER',
  'OPENING_BALANCE',
]);

/** Whether a permission set can print a document type (preview or generate; financial types need more). */
export function canPrintDocument(can: (code: string) => boolean, documentTypeCode: string): boolean {
  if (!can(PERM.generate) && !can(PERM.preview)) return false;
  return !FINANCIAL_DOCUMENT_TYPES.has(documentTypeCode.toUpperCase()) || can(PERM.financialPrint);
}

export function useCanPrint() {
  const can = useDocCan();
  return (documentTypeCode: string) => canPrintDocument(can, documentTypeCode);
}

/**
 * Printer button for one record (UX-003): one click prints the final PDF (company default layout) through
 * the browser's print dialog. Users who may only preview (no documents.generate + documents.download) get
 * the Print dialog instead. `icon` is the compact list-row form (named "Print <number>"); clicks never
 * reach the row.
 */
export function PrintButton({
  documentTypeCode,
  sourceResourceId,
  sourceLabel,
  variant = 'button',
  label = 'Print',
}: {
  documentTypeCode: string;
  sourceResourceId: string;
  sourceLabel: string;
  variant?: 'icon' | 'button';
  /** Button text (button form only). */
  label?: string;
}) {
  const canPrint = useCanPrint();
  const quick = useQuickPrint();
  const [open, setOpen] = useState(false);
  if (!canPrint(documentTypeCode) || !sourceResourceId) return null;
  const busy = !!quick.busy;
  const onPrint = () => {
    if (busy) return;
    if (quick.enabled) void quick.print({ documentTypeCode, sourceResourceId, sourceLabel });
    else setOpen(true);
  };
  return (
    // The dialog renders inside the row in React's tree: keep its clicks from opening the row.
    <div role="presentation" className="contents" onClick={(e) => e.stopPropagation()} data-print-hide="">
      {variant === 'icon' ? (
        <IconAction icon={<Printer />} label={`Print ${sourceLabel}`} busy={busy} onClick={onPrint} />
      ) : (
        <Button variant="secondary" icon={<Printer aria-hidden="true" />} busy={busy} onClick={onPrint}>
          {label}
        </Button>
      )}
      <GenerateDocumentDialog
        open={open}
        onClose={() => setOpen(false)}
        documentTypeCode={documentTypeCode}
        sourceResourceId={sourceResourceId}
        sourceLabel={sourceLabel}
      />
    </div>
  );
}

/** A list column with the row's Print button (empty when the user cannot print this type). */
export function usePrintColumn<T>(
  documentTypeCode: string | ((row: T) => string | undefined),
  id: (row: T) => string,
  label: (row: T) => string,
) {
  const can = useDocCan();
  const anyType =
    typeof documentTypeCode === 'string'
      ? canPrintDocument(can, documentTypeCode)
      : can(PERM.generate) || can(PERM.preview);
  if (!anyType) return [];
  return [
    {
      key: 'print',
      header: (
        <span className="sr-only" data-export-ignore="">
          Print
        </span>
      ),
      align: 'right' as const,
      className: 'w-12 py-2',
      cell: (row: T) => {
        const code = typeof documentTypeCode === 'string' ? documentTypeCode : documentTypeCode(row);
        return code ? (
          <PrintButton
            variant="icon"
            documentTypeCode={code}
            sourceResourceId={id(row)}
            sourceLabel={label(row)}
          />
        ) : null;
      },
    },
  ];
}

export interface PrintableDocument {
  /** Renderer document type code. */
  code: string;
  /** Menu wording, e.g. "Completion certificate". */
  label: string;
}

export interface PrintExportProps {
  documents?: PrintableDocument[];
  sourceResourceId?: string | null;
  sourceLabel: string;
  exportName?: string;
}

/**
 * Print and export for a detail screen, split for the standard document header (UX-002-C):
 * `printButton` is the one visible Print button; `menuItems` are the other print choices and the
 * exports for the header's "More" menu; `node` (dialogs and the page anchor) must be rendered once.
 */
export function usePrintExport({
  documents = [],
  sourceResourceId,
  sourceLabel,
  exportName,
}: PrintExportProps) {
  const can = useDocCan();
  const toast = useToast();
  const quick = useQuickPrint();
  const [openCode, setOpenCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const printable = sourceResourceId ? documents.filter((d) => canPrintDocument(can, d.code)) : [];
  const primary = printable[0];
  const canCompany = can('master.company.view');
  const name = exportName || sourceLabel;

  const printThisPage = () => void printPage(canCompany);
  const sheet = () => {
    const root = document.querySelector('main') ?? document.body;
    return sheetRows(scrapePage(root, name));
  };
  const exportAs = async (format: 'csv' | 'xlsx') => {
    setBusy(true);
    try {
      await downloadRows(sheet(), format, name);
    } catch {
      toast({ title: 'Export failed', body: 'Try again. If it keeps happening, tell support.' });
    } finally {
      setBusy(false);
    }
  };
  const pdfFromServer = !!(primary && sourceResourceId && can(PERM.preview));
  const exportPdf = async () => {
    if (!pdfFromServer || !primary || !sourceResourceId) {
      printThisPage();
      return;
    }
    setBusy(true);
    try {
      const f = await fetchFile.preview({
        documentTypeCode: primary.code,
        sourceResourceId,
        audience: 'Internal',
        outputFormat: 'PDF',
        language: 'en',
        templateId: null,
        isDraftPreview: true,
        idempotencyKey: null,
      });
      saveBlob(
        new Blob([f.blob], { type: 'application/pdf' }),
        sanitizeFileName(exportFileName(name, 'pdf'), 'document.pdf'),
      );
    } catch (e) {
      toast({ title: 'Could not prepare the PDF', body: docMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const target = (d: PrintableDocument) => ({
    documentTypeCode: d.code,
    sourceResourceId: sourceResourceId ?? '',
    sourceLabel,
  });
  /** One click: the final PDF straight to the print dialog; preview-only users get the options dialog. */
  const printDoc = (d: PrintableDocument) => {
    if (quick.busy) return;
    if (quick.enabled) void quick.print(target(d));
    else setOpenCode(d.code);
  };

  const printItems: MenuItem[] = [
    ...(primary
      ? [
          { label: 'Print options…', onSelect: () => setOpenCode(primary.code) },
          ...(quick.enabled
            ? [{ label: 'Download PDF', onSelect: () => void quick.download(target(primary)) }]
            : []),
        ]
      : []),
    ...printable.slice(1).map((d, i) => ({
      label: `Print ${d.label.toLowerCase()}`,
      onSelect: () => printDoc(d),
      divider: i === 0,
    })),
    { label: 'Print this page', onSelect: printThisPage, divider: true },
  ];
  const exportItems: MenuItem[] = [
    { label: 'Excel (.xlsx)', onSelect: () => void exportAs('xlsx') },
    { label: 'CSV', onSelect: () => void exportAs('csv') },
    { label: pdfFromServer ? 'PDF' : 'PDF (via print)', onSelect: () => void exportPdf() },
  ];
  const open = printable.find((d) => d.code === openCode);
  const button = (
    <Button
      variant="secondary"
      icon={<Printer aria-hidden="true" />}
      busy={!!quick.busy}
      onClick={primary ? () => printDoc(primary) : printThisPage}
      data-print-hide=""
    >
      Print
    </Button>
  );
  /** Print, plus a small chevron menu with the print options (only when there is a server document). */
  const printButton = primary ? (
    <div className="inline-flex items-center gap-1" data-print-hide="">
      {button}
      <MenuButton
        iconOnly
        label="Print options"
        ariaLabel="More print options"
        chevron={false}
        icon={<ChevronDown aria-hidden="true" />}
        busy={!!quick.busy}
        items={printItems}
      />
    </div>
  ) : (
    button
  );
  const node = (
    <>
      {sourceResourceId ? (
        <GenerateDocumentDialog
          open={!!open}
          onClose={() => setOpenCode(undefined)}
          documentTypeCode={open?.code ?? primary?.code}
          sourceResourceId={sourceResourceId}
          sourceLabel={sourceLabel}
        />
      ) : null}
    </>
  );
  return {
    busy,
    hasServerDocument: !!primary,
    printButton,
    printItems,
    exportItems,
    /** For a "More" menu: "Export as …" (print choices sit in the Print button's own menu). */
    menuItems: exportItems.map((it, i) => ({
      ...it,
      label: `Export as ${it.label}`,
      divider: i === 0,
    })) as MenuItem[],
    node,
  };
}

/**
 * Same-page Print and Export for a detail screen's action bar.
 * - Print: one click prints the server document (first of `documents` the user may print); "More print
 *   options" holds Print options…, Download PDF, the other documents and "Print this page". Without a
 *   server document (or the permission) Print prints this page.
 * - Export: Excel / CSV of what the page shows (header fields, lines, totals) and PDF — the server preview
 *   when there is a document type, otherwise the browser's print to PDF.
 */
export function PrintExportActions(props: PrintExportProps) {
  const p = usePrintExport(props);
  return (
    <>
      {p.printButton}
      <MenuButton
        label="Export"
        icon={<FileDown aria-hidden="true" className="size-4" />}
        busy={p.busy}
        items={p.exportItems}
      />
      {p.node}
    </>
  );
}
