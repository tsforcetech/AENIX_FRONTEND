import { describe, expect, it } from 'vitest';
import { fileNameFromDisposition } from '@/shared/api/http';
import { docMessage, words } from './documents-api';
import {
  attachmentProblem,
  contentTypeFor,
  fileToBase64,
  formatBytes,
  plainServerText,
  previewKind,
  sanitizeFileName,
} from './files';
import { RECORD_SOURCES, recordRows, recordSearchPath, recordSourceFor } from './source-records';
import { ProblemDetailsError } from '@/shared/api/problem-details';

describe('sanitizeFileName', () => {
  it('keeps a plain name', () => expect(sanitizeFileName('JOB-0001.pdf')).toBe('JOB-0001.pdf'));
  it('drops directories and traversal', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('C:\\temp\\x.pdf')).toBe('x.pdf');
  });
  it('removes control and reserved characters', () =>
    expect(sanitizeFileName('a<b>:"c|?*\u0001.pdf')).toBe('abc.pdf'));
  it('falls back for empty, dot-only and reserved device names', () => {
    expect(sanitizeFileName('')).toBe('document');
    expect(sanitizeFileName('...')).toBe('document');
    expect(sanitizeFileName('CON.pdf', 'file')).toBe('file');
  });
  it('limits the length', () => expect(sanitizeFileName(`${'a'.repeat(300)}.pdf`).length).toBe(120));
});

describe('previewKind', () => {
  it('maps only safe types to inline previews', () => {
    expect(previewKind('application/pdf')).toBe('pdf');
    expect(previewKind('image/png')).toBe('image');
    expect(previewKind('text/html; charset=utf-8')).toBe('html');
    expect(previewKind('image/svg+xml')).toBe('none');
    expect(previewKind('application/octet-stream')).toBe('none');
  });
});

describe('attachments', () => {
  it('accepts allowed files and explains refusals', () => {
    expect(attachmentProblem({ name: 'note.PDF', size: 10 })).toBeUndefined();
    expect(attachmentProblem({ name: 'run.exe', size: 10 })).toMatch(/PDF, PNG/);
    expect(attachmentProblem({ name: 'a.pdf', size: 0 })).toMatch(/empty/);
    expect(attachmentProblem({ name: 'a.pdf', size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
  });
  it('declares a content type by extension when the browser gives none', () => {
    expect(contentTypeFor({ name: 'a.xlsx', type: '' })).toMatch(/spreadsheetml/);
    expect(contentTypeFor({ name: 'a.png', type: 'image/png' })).toBe('image/png');
  });
  it('encodes Base64 without a data: prefix', async () => {
    expect(await fileToBase64(new Blob(['%PDF']))).toBe('JVBERg==');
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});

describe('server text', () => {
  it('strips the machine code prefix', () => {
    expect(plainServerText("CannotReprint: Original artifact is 'Failed'.")).toBe(
      "Original artifact is 'Failed'.",
    );
    expect(plainServerText('Reason is required.')).toBe('Reason is required.');
  });
  it('shows 400/409 sentences but keeps 403 generic', () => {
    const e400 = new ProblemDetailsError({
      status: 400,
      detail: 'UnsupportedFileType: Extension is not permitted.',
    });
    expect(docMessage(e400)).toBe('Extension is not permitted.');
    const e403 = new ProblemDetailsError({
      status: 403,
      detail: "Missing required permission 'documents.share'.",
    });
    expect(docMessage(e403)).toBe('You do not have permission to perform this action.');
  });
  it('turns codes into words', () => {
    expect(words('SALES_INVOICE')).toBe('Sales invoice');
    expect(words('SalesOrder')).toBe('Sales order');
  });
});

describe('Content-Disposition', () => {
  it('prefers filename*', () => {
    expect(fileNameFromDisposition(`attachment; filename="a.pdf"; filename*=UTF-8''J%C3%B6b.pdf`)).toBe(
      'Jöb.pdf',
    );
    expect(fileNameFromDisposition('attachment; filename="x y.pdf"')).toBe('x y.pdf');
    expect(fileNameFromDisposition(null)).toBeUndefined();
  });
});

describe('record sources', () => {
  it('maps renderer codes to searchable lists', () => {
    expect(recordSourceFor('job_card')?.key).toBe('job');
    expect(recordSourceFor('PURCHASE_ORDER')?.resourceType).toBe('PurchaseOrder');
    expect(recordSourceFor('TRIAL_BALANCE')).toBeUndefined();
  });
  it('searches on the server when the list supports it, else filters the first page', () => {
    expect(recordSearchPath(RECORD_SOURCES.job!, ' JOB-1 ')).toBe(
      '/api/v1/operations/jobs?search=JOB-1&page=1&pageSize=20',
    );
    expect(recordSearchPath(RECORD_SOURCES.quotation!, 'Q')).toBe(
      '/api/v1/commercial/quotations?page=1&pageSize=100',
    );
    const data = {
      items: [
        { id: '1', quotationNumber: 'QT-1' },
        { id: '2', quotationNumber: 'QT-2' },
      ],
    };
    expect(recordRows(RECORD_SOURCES.quotation!, data, 'qt-2').map((r) => r.id)).toEqual(['2']);
    expect(recordRows(RECORD_SOURCES.job!, data, 'anything')).toHaveLength(2);
  });
});
