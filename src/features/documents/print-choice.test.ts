import { describe, expect, it } from 'vitest';
import type { DocumentTemplate } from './documents-api';
import {
  effectiveLayout,
  initialChoice,
  layoutOptions,
  printChoiceKey,
  printRequest,
  readPrintChoice,
  writePrintChoice,
} from './print-choice';

function memory(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const tpl = (over: Partial<DocumentTemplate>) =>
  ({ id: 't', name: 'T', language: 'en', status: 'Active', isDefault: false, ...over }) as DocumentTemplate;

describe('remembered print choice', () => {
  it('stores only the layout, language and copy under a per-type key', () => {
    const s = memory();
    writePrintChoice('quotation', { templateId: 'tpl-2', language: 'ar', audience: 'Customer' }, s);
    expect(printChoiceKey('quotation')).toBe('aenix.print.QUOTATION');
    expect(JSON.parse(s.getItem('aenix.print.QUOTATION')!)).toEqual({
      templateId: 'tpl-2',
      language: 'ar',
      audience: 'Customer',
    });
    expect(readPrintChoice('QUOTATION', s)).toEqual({
      templateId: 'tpl-2',
      language: 'ar',
      audience: 'Customer',
    });
  });

  it('drops values that are not offered or not plain ids', () => {
    const s = memory();
    s.setItem(
      'aenix.print.QUOTATION',
      JSON.stringify({ templateId: '<script>', language: 'fr', audience: 'Hacker', token: 'x' }),
    );
    expect(readPrintChoice('QUOTATION', s)).toBeUndefined();
    s.setItem('aenix.print.QUOTATION', JSON.stringify({ templateId: null, language: 'en', audience: 'x' }));
    expect(readPrintChoice('QUOTATION', s)).toEqual({ templateId: null, language: 'en' });
  });

  it('survives broken or unavailable storage', () => {
    const s = memory();
    s.setItem('aenix.print.QUOTATION', '{not json');
    expect(readPrintChoice('QUOTATION', s)).toBeUndefined();
    expect(readPrintChoice('QUOTATION', undefined)).toBeUndefined();
    const throwing = {
      ...memory(),
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    } as Storage;
    expect(readPrintChoice('QUOTATION', throwing)).toBeUndefined();
    expect(() =>
      writePrintChoice('QUOTATION', { templateId: null, language: 'en', audience: 'Internal' }, throwing),
    ).not.toThrow();
  });

  it('starts from the remembered language and copy only when still offered', () => {
    expect(initialChoice(undefined, ['Internal', 'Customer'], 'Customer')).toEqual({
      language: 'en',
      audience: 'Customer',
    });
    expect(
      initialChoice({ language: 'ar', audience: 'Internal' }, ['Internal', 'Customer'], 'Customer'),
    ).toEqual({ language: 'ar', audience: 'Internal' });
    expect(initialChoice({ audience: 'Vendor' }, ['Internal', 'Customer'], 'Customer').audience).toBe(
      'Customer',
    );
  });
});

describe('layout options', () => {
  const templates = [
    tpl({ id: 'b', name: 'Branded', language: 'en' }),
    tpl({ id: 'd', name: 'Standard', language: 'en', isDefault: true }),
    tpl({ id: 'a', name: 'Arabic', language: 'ar' }),
    tpl({ id: 'x', name: 'Old', language: 'en', status: 'Archived' }),
  ];
  it('lists the company default first (named after it), then the other active layouts for the language', () => {
    expect(layoutOptions(templates, 'en')).toEqual([
      { value: '', label: 'Standard (default)' },
      { value: 'b', label: 'Branded' },
    ]);
    expect(layoutOptions(templates, 'ar')).toEqual([
      { value: '', label: 'Company default layout' },
      { value: 'a', label: 'Arabic' },
    ]);
    expect(layoutOptions([], 'en')).toEqual([{ value: '', label: 'Company default layout' }]);
  });
  it('falls back to the company default when the remembered layout is gone', () => {
    const opts = layoutOptions(templates, 'en');
    expect(effectiveLayout('b', opts)).toBe('b');
    expect(effectiveLayout('gone', opts)).toBe('');
    expect(effectiveLayout(null, opts)).toBe('');
    expect(effectiveLayout(undefined, opts)).toBe('');
  });
});

describe('printRequest', () => {
  const target = { documentTypeCode: 'QUOTATION', sourceResourceId: 'q1' };
  it('asks for the final PDF with the chosen layout, language and copy', () => {
    expect(
      printRequest(target, { templateId: 'b', language: 'ar', audience: 'Customer' }, false, 'k1'),
    ).toEqual({
      documentTypeCode: 'QUOTATION',
      sourceResourceId: 'q1',
      audience: 'Customer',
      outputFormat: 'PDF',
      language: 'ar',
      templateId: 'b',
      isDraftPreview: false,
      idempotencyKey: 'k1',
    });
  });
  it('sends null for the company default and no key for a preview', () => {
    const r = printRequest(target, { templateId: null, language: 'en', audience: 'Internal' }, true);
    expect(r).toMatchObject({ templateId: null, isDraftPreview: true, idempotencyKey: null });
  });
  it('uses a fresh idempotency key for every print', () => {
    const c = { templateId: null, language: 'en', audience: 'Internal' };
    const a = printRequest(target, c, false).idempotencyKey;
    expect(a).toBeTruthy();
    expect(a).not.toBe(printRequest(target, c, false).idempotencyKey);
  });
});

describe('net prices only (BE-150)', () => {
  it('asks for net prices only on commercial and invoice documents when ticked', () => {
    const c = { templateId: null, language: 'en', audience: 'Customer', netPricesOnly: true };
    expect(printRequest({ documentTypeCode: 'QUOTATION', sourceResourceId: 'q' }, c, true)).toMatchObject({
      showNetPricesOnly: true,
    });
    expect(printRequest({ documentTypeCode: 'GRN', sourceResourceId: 'g' }, c, true)).not.toHaveProperty(
      'showNetPricesOnly',
    );
    expect(
      printRequest(
        { documentTypeCode: 'QUOTATION', sourceResourceId: 'q' },
        { ...c, netPricesOnly: false },
        true,
      ),
    ).not.toHaveProperty('showNetPricesOnly');
  });
});
