import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api, type ApiFile } from '@/shared/api/http';
import { useToast } from '@/shared/ui/Toast';
import {
  DOCS,
  docKeys,
  docMessage,
  docPaths,
  fetchFile,
  newKey,
  PERM,
  useDocCan,
  type DocumentArtifact,
  type DocumentTypeConfig,
  type GenerateRequest,
} from './documents-api';
import { saveBlob, sanitizeFileName } from './files';

/**
 * One-click Print (UX-003). Print = POST /documents/generate (the final, numbered PDF with the company
 * default layout) → GET /artifacts/{id}/download → the browser's print dialog for that PDF.
 * /documents/preview is never used here: the server stamps every preview "DRAFT PREVIEW"
 * (DocumentGenerationAndExportService.cs:74).
 */

export interface QuickPrintTarget {
  /** Renderer document type code (e.g. QUOTATION). */
  documentTypeCode: string;
  sourceResourceId: string;
  /** Record number shown to the user (e.g. QT-261209-0001). */
  sourceLabel: string;
}

/** Which copy a one-click print makes: the customer's, else the vendor's, else the internal copy. */
export function chooseAudience(types: readonly DocumentTypeConfig[] | undefined, code: string): string {
  const t = types?.find((x) => x.code.toUpperCase() === code.toUpperCase());
  const supported = t?.supportedAudiences ?? [];
  for (const a of ['Customer', 'Vendor'] as const) if (supported.includes(a)) return a;
  return 'Internal';
}

/** The generate request for a one-click print: PDF, English, company default layout, final copy. */
export function quickRequest(target: QuickPrintTarget, audience: string, key = newKey()): GenerateRequest {
  return {
    documentTypeCode: target.documentTypeCode,
    sourceResourceId: target.sourceResourceId,
    audience,
    outputFormat: 'PDF',
    language: 'en',
    templateId: null,
    isDraftPreview: false,
    idempotencyKey: key,
  };
}

/** Generate the document and fetch its PDF. A fresh idempotency key per call (one document per click). */
export async function generatePdf(
  body: GenerateRequest,
): Promise<{ artifact: DocumentArtifact; file: ApiFile }> {
  const artifact = await api.post<DocumentArtifact>(docPaths.generate, body);
  const file = await fetchFile.artifact(artifact.id);
  return { artifact, file };
}

const CLEANUP_MS = 60_000;

/**
 * Open the browser's print dialog for a PDF without leaving the page: a hidden same-origin iframe with an
 * object URL; when it has loaded, its window prints. If the browser refuses (no PDF viewer, blocked), the
 * PDF opens in a new tab instead. The iframe and URL are removed a minute later.
 */
export function printPdfBlob(blob: Blob, doc: Document = document): HTMLIFrameElement {
  const win = doc.defaultView ?? window;
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
  doc.querySelectorAll('iframe[data-quick-print]').forEach((f) => f.remove());
  const frame = doc.createElement('iframe');
  frame.setAttribute('data-quick-print', '');
  frame.title = 'Document for printing';
  Object.assign(frame.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '0',
    height: '0',
    border: '0',
  });
  let fellBack = false;
  const fallback = () => {
    if (fellBack) return;
    fellBack = true;
    win.open(url, '_blank', 'noopener');
  };
  frame.addEventListener('load', () => {
    try {
      const w = frame.contentWindow;
      if (!w) throw new Error('no window');
      w.focus();
      w.print();
    } catch {
      fallback();
    }
  });
  frame.src = url;
  doc.body.append(frame);
  win.setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(url);
  }, CLEANUP_MS);
  return frame;
}

/** Whether a permission set allows one-click print / download (otherwise Print opens the options dialog). */
export function canQuickPrint(can: (code: string) => boolean): boolean {
  return can(PERM.generate) && can(PERM.download);
}

/**
 * One-click Print and Download PDF for a record. `busy` is the document type code being prepared;
 * repeated clicks while busy are ignored.
 */
export function useQuickPrint() {
  const can = useDocCan();
  const qc = useQueryClient();
  const toast = useToast();
  const running = useRef(false);
  const [busy, setBusy] = useState<string>();

  const audienceFor = async (code: string) => {
    if (!can(PERM.typeView)) return 'Internal';
    try {
      const types = await qc.fetchQuery({
        queryKey: docKeys.types,
        queryFn: ({ signal }) => api.get<DocumentTypeConfig[]>(`${DOCS}/types`, { signal }),
        staleTime: 5 * 60_000,
      });
      return chooseAudience(types, code);
    } catch {
      return 'Internal';
    }
  };

  const run = async (mode: 'print' | 'download', target: QuickPrintTarget) => {
    if (running.current || !target.sourceResourceId) return;
    running.current = true;
    setBusy(target.documentTypeCode);
    try {
      const audience = await audienceFor(target.documentTypeCode);
      const { artifact, file } = await generatePdf(quickRequest(target, audience));
      const pdf = new Blob([file.blob], { type: 'application/pdf' });
      if (mode === 'print') printPdfBlob(pdf);
      else
        saveBlob(
          pdf,
          sanitizeFileName(artifact.fileName || `${target.sourceLabel}.pdf`, `${target.sourceLabel}.pdf`),
        );
      void qc.invalidateQueries({ queryKey: ['documents', 'artifacts'] });
    } catch (e) {
      toast({
        title: mode === 'print' ? `Could not print ${target.sourceLabel}` : 'Could not download the PDF',
        body: docMessage(e),
      });
    } finally {
      running.current = false;
      setBusy(undefined);
    }
  };

  return {
    /** Print and Download PDF work in one click (documents.generate and documents.download). */
    enabled: canQuickPrint(can),
    busy,
    print: (t: QuickPrintTarget) => run('print', t),
    download: (t: QuickPrintTarget) => run('download', t),
  };
}
