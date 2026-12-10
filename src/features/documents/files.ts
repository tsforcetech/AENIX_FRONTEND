/**
 * File helpers for document output and attachments (FE-INT-07-B). Pure functions are unit tested.
 * Server file names are display hints only: they are reduced to a safe base name before use.
 */

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** A file name that is safe to offer to the browser's save dialog (no paths, controls or reserved names). */
export function sanitizeFileName(raw: string | null | undefined, fallback = 'document'): string {
  const base = String(raw ?? '')
    .split(/[\\/]/)
    .pop()!
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120);
  const stem = base.replace(/\.[^.]*$/, '');
  if (!base || RESERVED.test(stem)) return fallback;
  return base;
}

/** How a server file can be shown inside the app without running its content. */
export type PreviewKind = 'pdf' | 'image' | 'html' | 'none';

export function previewKind(contentType: string): PreviewKind {
  const t = contentType.split(';')[0]!.trim().toLowerCase();
  if (t === 'application/pdf') return 'pdf';
  if (t === 'image/png' || t === 'image/jpeg') return 'image';
  if (t === 'text/html') return 'html';
  return 'none';
}

/** Save a Blob through a temporary object URL; the URL is revoked right after the click. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFileName(fileName);
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Base64 (no data: prefix) of a file's bytes, for JSON upload bodies. */
export async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/** Attachment rules enforced by the server (DocumentGenerationAndExportService.ValidateAttachment). */
export const ATTACHMENT_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.csv', '.xlsx', '.txt'] as const;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** Logo rule (DocumentAdminService.UpsertBrandingProfileAsync): PNG or JPEG, at most 2 MB. */
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
};

export const extensionOf = (name: string) => {
  const m = /\.[^.]+$/.exec(name.trim());
  return m ? m[0].toLowerCase() : '';
};

/** Plain-English reason a file cannot be attached, or undefined when it can. */
export function attachmentProblem(file: { name: string; size: number }): string | undefined {
  const ext = extensionOf(file.name);
  if (!(ATTACHMENT_EXTENSIONS as readonly string[]).includes(ext))
    return 'Choose a PDF, PNG, JPG, CSV, XLSX or TXT file.';
  if (file.size <= 0) return 'This file is empty.';
  if (file.size > MAX_ATTACHMENT_BYTES) return 'Files can be at most 10 MB.';
  return undefined;
}

/** The content type to declare for an upload: the browser's when known, otherwise by extension. */
export function contentTypeFor(file: { name: string; type: string }): string {
  return file.type || CONTENT_TYPES[extensionOf(file.name)] || 'application/octet-stream';
}

export function formatBytes(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Server messages carry a leading machine code ("CannotReprint: Original artifact is 'Failed'.").
 * Only the human sentence is shown on screen.
 */
export function plainServerText(detail: string | undefined): string | undefined {
  if (!detail) return undefined;
  return detail.replace(/^[A-Z][A-Za-z]+:\s+/, '').trim() || undefined;
}
