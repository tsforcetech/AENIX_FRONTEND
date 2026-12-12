import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentTypeConfig } from './documents-api';

const post = vi.fn();
const apiFile = vi.fn();
vi.mock('@/shared/api/http', () => ({
  api: { post: (...a: unknown[]) => post(...a), get: vi.fn() },
  apiFile: (...a: unknown[]) => apiFile(...a),
}));

const { canQuickPrint, chooseAudience, generatePdf, printPdfBlob, quickRequest } =
  await import('./quick-print');

const type = (code: string, supportedAudiences: string[]) =>
  ({ code, supportedAudiences }) as unknown as DocumentTypeConfig;

describe('chooseAudience (which copy one-click Print makes)', () => {
  it('prefers the customer copy, then the vendor copy, else internal', () => {
    expect(chooseAudience([type('QUOTATION', ['Internal', 'Customer'])], 'QUOTATION')).toBe('Customer');
    expect(chooseAudience([type('PURCHASE_ORDER', ['Vendor', 'Internal'])], 'PURCHASE_ORDER')).toBe('Vendor');
    expect(chooseAudience([type('X', ['Vendor', 'Customer'])], 'X')).toBe('Customer');
    expect(chooseAudience([type('JOURNAL_VOUCHER', ['Internal'])], 'JOURNAL_VOUCHER')).toBe('Internal');
  });
  it('uses the internal copy when the document type is unknown', () => {
    expect(chooseAudience(undefined, 'QUOTATION')).toBe('Internal');
    expect(chooseAudience([], 'QUOTATION')).toBe('Internal');
    expect(chooseAudience([type('OTHER', ['Customer'])], 'QUOTATION')).toBe('Internal');
    expect(chooseAudience([type('QUOTATION', [])], 'QUOTATION')).toBe('Internal');
  });
  it('matches the type code without regard to case', () => {
    expect(chooseAudience([type('QUOTATION', ['Customer'])], 'quotation')).toBe('Customer');
  });
});

describe('quickRequest', () => {
  it('asks for the final PDF in English with the company default layout', () => {
    expect(
      quickRequest(
        { documentTypeCode: 'QUOTATION', sourceResourceId: 'q1', sourceLabel: 'QT-1' },
        'Customer',
        'k1',
      ),
    ).toEqual({
      documentTypeCode: 'QUOTATION',
      sourceResourceId: 'q1',
      audience: 'Customer',
      outputFormat: 'PDF',
      language: 'en',
      templateId: null,
      isDraftPreview: false,
      idempotencyKey: 'k1',
    });
  });
  it('uses a fresh idempotency key for every click', () => {
    const t = { documentTypeCode: 'QUOTATION', sourceResourceId: 'q1', sourceLabel: 'QT-1' };
    const a = quickRequest(t, 'Internal').idempotencyKey;
    const b = quickRequest(t, 'Internal').idempotencyKey;
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });
});

describe('canQuickPrint', () => {
  const can = (granted: string[]) => (c: string) => granted.includes(c);
  it('needs both documents.generate and documents.download', () => {
    expect(canQuickPrint(can(['documents.generate', 'documents.download']))).toBe(true);
    expect(canQuickPrint(can(['documents.generate']))).toBe(false);
    expect(canQuickPrint(can(['documents.preview', 'documents.download']))).toBe(false);
  });
});

describe('generatePdf', () => {
  it('generates, then downloads the stored artifact (never the watermarked preview)', async () => {
    post.mockResolvedValueOnce({ id: 'art 1', fileName: 'QT-1.pdf' });
    apiFile.mockResolvedValueOnce({ blob: new Blob(['%PDF']), contentType: 'application/pdf' });
    const body = quickRequest(
      { documentTypeCode: 'QUOTATION', sourceResourceId: 'q1', sourceLabel: 'QT-1' },
      'Customer',
    );
    const r = await generatePdf(body);
    expect(post).toHaveBeenCalledWith('/api/v1/documents/generate', body);
    expect(apiFile).toHaveBeenCalledWith('/api/v1/documents/artifacts/art%201/download');
    expect(r.artifact.id).toBe('art 1');
  });
});

describe('printPdfBlob', () => {
  const create = vi.fn(() => 'blob:pdf-1');
  const revoke = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('prints the PDF from a hidden frame and cleans up later', () => {
    const frame = printPdfBlob(new Blob(['%PDF']));
    expect(document.querySelectorAll('iframe[data-quick-print]')).toHaveLength(1);
    expect(frame.getAttribute('src')).toBe('blob:pdf-1');
    expect((create.mock.calls[0] as unknown as [Blob])[0].type).toBe('application/pdf');
    const print = vi.fn();
    const focus = vi.fn();
    Object.defineProperty(frame, 'contentWindow', { value: { print, focus } });
    frame.dispatchEvent(new Event('load'));
    expect(print).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(60_000);
    expect(document.querySelectorAll('iframe[data-quick-print]')).toHaveLength(0);
    expect(revoke).toHaveBeenCalledWith('blob:pdf-1');
  });

  it('opens the PDF in a new tab when the frame cannot print', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const frame = printPdfBlob(new Blob(['%PDF']));
    Object.defineProperty(frame, 'contentWindow', {
      value: {
        focus: () => undefined,
        print: () => {
          throw new Error('blocked');
        },
      },
    });
    frame.dispatchEvent(new Event('load'));
    expect(open).toHaveBeenCalledWith('blob:pdf-1', '_blank', 'noopener');
  });

  it('replaces an earlier print frame', () => {
    printPdfBlob(new Blob(['a']));
    printPdfBlob(new Blob(['b']));
    expect(document.querySelectorAll('iframe[data-quick-print]')).toHaveLength(1);
  });
});
