import { describe, expect, it } from 'vitest';
import {
  bytesToBase64,
  canProcess,
  canReview,
  contentTypeFor,
  csvRowCount,
  fileSize,
  num,
  PARTY_ID_HEADER,
  PARTY_TYPE_HEADER,
  partyHeaders,
  partyKey,
  safeFileName,
  uploadProblem,
} from './portal-logic';

const MEMBERSHIPS = [
  { partyType: 'Customer', partyId: 'AAAA-1' },
  { partyType: 'Customer', partyId: 'BBBB-2' },
];

describe('partyHeaders', () => {
  it('sends nothing without an explicit selection', () => {
    expect(partyHeaders(null, 'u1', MEMBERSHIPS)).toBeUndefined();
  });

  it('sends the headers for a membership the user holds', () => {
    expect(
      partyHeaders({ userId: 'U1', partyType: 'Customer', partyId: 'bbbb-2' }, 'u1', MEMBERSHIPS),
    ).toEqual({
      [PARTY_TYPE_HEADER]: 'Customer',
      [PARTY_ID_HEADER]: 'BBBB-2',
    });
  });

  it('never sends a party the user does not hold', () => {
    expect(
      partyHeaders({ userId: 'u1', partyType: 'Customer', partyId: 'CCCC-3' }, 'u1', MEMBERSHIPS),
    ).toBeUndefined();
    expect(
      partyHeaders({ userId: 'u1', partyType: 'Vendor', partyId: 'AAAA-1' }, 'u1', MEMBERSHIPS),
    ).toBeUndefined();
  });

  it('never carries a selection over to another user', () => {
    expect(
      partyHeaders({ userId: 'u1', partyType: 'Customer', partyId: 'AAAA-1' }, 'u2', MEMBERSHIPS),
    ).toBeUndefined();
    expect(
      partyHeaders({ userId: 'u1', partyType: 'Customer', partyId: 'AAAA-1' }, undefined, MEMBERSHIPS),
    ).toBeUndefined();
  });

  it('sends nothing while memberships are unknown', () => {
    expect(
      partyHeaders({ userId: 'u1', partyType: 'Customer', partyId: 'AAAA-1' }, 'u1', undefined),
    ).toBeUndefined();
  });
});

describe('partyKey', () => {
  it('partitions caches per user and party', () => {
    expect(partyKey(undefined, null)).toBe('anonymous');
    expect(partyKey('U1', null)).toBe('u1:primary');
    expect(partyKey('u1', { userId: 'u1', partyType: 'Customer', partyId: 'A' })).toBe('u1:customer:a');
    expect(partyKey('u2', { userId: 'u1', partyType: 'Customer', partyId: 'A' })).toBe('u2:primary');
  });
});

describe('num', () => {
  it('reads numbers and numeric strings, else 0', () => {
    expect(num(3)).toBe(3);
    expect(num('12.5')).toBe(12.5);
    expect(num('')).toBe(0);
    expect(num('abc')).toBe(0);
    expect(num(null)).toBe(0);
    expect(num(Number.NaN)).toBe(0);
  });
});

describe('uploadProblem', () => {
  it('accepts allowed types within the limit', () => {
    expect(uploadProblem({ name: 'pod.pdf', size: 100 })).toBeUndefined();
    expect(uploadProblem({ name: 'PHOTO.JPEG', size: 100 })).toBeUndefined();
  });

  it('rejects other types, empty, oversize and path-like names', () => {
    expect(uploadProblem({ name: 'run.exe', size: 10 })).toMatch(/not accepted/);
    expect(uploadProblem({ name: 'noext', size: 10 })).toMatch(/not accepted/);
    expect(uploadProblem({ name: 'a.pdf', size: 0 })).toMatch(/empty/);
    expect(uploadProblem({ name: 'a.pdf', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(uploadProblem({ name: '../a.pdf', size: 10 })).toMatch(/not allowed/);
    expect(uploadProblem({ name: '  ', size: 10 })).toMatch(/Choose/);
  });
});

describe('safeFileName', () => {
  it('strips path parts, reserved characters and leading dots', () => {
    expect(safeFileName('../../etc/passwd', 'x')).toBe('passwd');
    expect(safeFileName('C:\\temp\\re<po>rt?.pdf', 'x')).toBe('report.pdf');
    expect(safeFileName('.hidden', 'x')).toBe('hidden');
    expect(safeFileName('a\u0000b.csv', 'x')).toBe('ab.csv');
  });

  it('falls back when nothing is left', () => {
    expect(safeFileName(undefined, 'download')).toBe('download');
    expect(safeFileName('...', 'download')).toBe('download');
  });
});

describe('file helpers', () => {
  it('guesses a content type from the extension', () => {
    expect(contentTypeFor({ name: 'a.PDF', type: '' })).toBe('application/pdf');
    expect(contentTypeFor({ name: 'a.csv', type: 'text/x-csv' })).toBe('text/x-csv');
  });

  it('encodes bytes as base64', () => {
    expect(bytesToBase64(new TextEncoder().encode('hello'))).toBe('aGVsbG8=');
    expect(bytesToBase64(new Uint8Array())).toBe('');
  });

  it('formats sizes and counts csv rows', () => {
    expect(fileSize(500)).toBe('500 B');
    expect(fileSize(2048)).toBe('2.0 KB');
    expect(csvRowCount('a,b\n1,2\n3,4\n')).toBe(2);
    expect(csvRowCount('')).toBe(0);
  });
});

describe('submission workflow', () => {
  it('allows review only before a final or processing state', () => {
    expect(canReview('PendingReview')).toBe(true);
    expect(canReview('Processing')).toBe(false);
    expect(canReview('Processed')).toBe(false);
  });

  it('allows processing only once approved or after a failure', () => {
    expect(canProcess('ApprovedForProcessing')).toBe(true);
    expect(canProcess('ProcessingFailed')).toBe(true);
    expect(canProcess('PendingReview')).toBe(false);
  });
});
