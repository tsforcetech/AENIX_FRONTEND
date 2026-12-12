import { api, type ApiFile } from '@/shared/api/http';
import {
  docPaths,
  fetchFile,
  type DocumentArtifact,
  type DocumentTypeConfig,
  type GenerateRequest,
} from './documents-api';

/**
 * Print helpers (UX-003, UX-005). Print = POST /documents/generate (the final, numbered PDF) →
 * GET /artifacts/{id}/download → the browser's print dialog for that PDF. /documents/preview is only the
 * optional in-dialog preview: the server stamps every preview "DRAFT PREVIEW"
 * (DocumentGenerationAndExportService.cs:74).
 */

/** Which copy Print preselects: the customer's, else the vendor's, else the internal copy. */
export function chooseAudience(types: readonly DocumentTypeConfig[] | undefined, code: string): string {
  const t = types?.find((x) => x.code.toUpperCase() === code.toUpperCase());
  const supported = t?.supportedAudiences ?? [];
  for (const a of ['Customer', 'Vendor'] as const) if (supported.includes(a)) return a;
  return 'Internal';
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
