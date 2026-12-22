import { describe, expect, it } from 'vitest';
import {
  NO_EXTRAS,
  createExtras,
  extrasOf,
  extrasReadback,
  maskTail,
  remittanceOptions,
  servicePeriodProblem,
  updateExtras,
} from './invoice-extras';
import { canRestore, creditLinesBody, creditNoteProblem } from './credit-note';
import { mixedVatProblem } from '@/features/ops-purchase-orders/PoCreateForm';
import { blockedArtifactMessage } from '@/features/documents/documents-api';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import type { FinLine } from './docs-api';

describe('invoice extras (INVOICE-001)', () => {
  it('checks the service period', () => {
    expect(servicePeriodProblem('', '')).toBe(false);
    expect(servicePeriodProblem('2026-10-01', '')).toMatch(/both/);
    expect(servicePeriodProblem('2026-10-05', '2026-10-01')).toMatch(/ends before/);
    expect(servicePeriodProblem('2026-10-01', '2026-10-31')).toBe(false);
  });

  it('sends blanks as null on create', () => {
    expect(createExtras({ ...NO_EXTRAS, branchId: 'b-1' })).toEqual({
      servicePeriodFrom: null,
      servicePeriodTo: null,
      customerContactId: null,
      branchId: 'b-1',
      remittanceBankAccountId: null,
      customerProjectId: null,
    });
    expect(createExtras(NO_EXTRAS, false)).not.toHaveProperty('customerProjectId');
  });

  it('clears what the user emptied on a draft edit and leaves untouched blanks alone', () => {
    const before = extrasOf({
      servicePeriodFrom: '2026-10-01T00:00:00',
      servicePeriodTo: '2026-10-31',
      customerContactId: 'c-1',
      branchId: 'b-1',
      remittanceBankAccountId: null,
      customerProjectId: 'p-1',
    });
    expect(before.servicePeriodFrom).toBe('2026-10-01');
    const out = updateExtras(before, {
      ...before,
      servicePeriodFrom: '',
      servicePeriodTo: '',
      customerContactId: '',
    });
    expect(out).toMatchObject({
      clearServicePeriod: true,
      clearCustomerContact: true,
      customerContactId: null,
      branchId: 'b-1',
      customerProjectId: 'p-1',
    });
    expect(out).not.toHaveProperty('clearBranch');
    expect(out).not.toHaveProperty('clearRemittanceBankAccount');
    expect(out).not.toHaveProperty('remittanceBankAccountId');
  });

  it('offers only approved bank accounts in the currency and branch, masked', () => {
    const base = {
      accountCode: 'A',
      accountName: 'Main',
      accountType: 'Bank',
      currencyCode: 'AED',
      isActive: true,
      isRemittanceApproved: true,
      maskedAccountNumber: '****1111',
    };
    const opts = remittanceOptions(
      [
        { ...base, id: '1' },
        { ...base, id: '2', isRemittanceApproved: false },
        { ...base, id: '3', currencyCode: 'USD' },
        { ...base, id: '4', branchId: 'b-2' },
        { ...base, id: '5', branchId: 'b-1' },
        { ...base, id: '6', accountType: 'Cash' },
      ],
      'aed',
      'b-1',
    );
    expect(opts.map((o) => o.value)).toEqual(['1', '5']);
    expect(opts[0]?.label).toBe('Main · ****1111 · AED');
  });

  it('reads back the snapshots without full bank numbers', () => {
    const rows = extrasReadback({
      servicePeriodFrom: '2026-10-01',
      servicePeriodTo: '2026-10-31',
      customerProjectSnapshot: 'Test project',
      customerContactSnapshotJson: JSON.stringify({ FullName: 'Test Person', JobTitle: 'Buyer' }),
      branchSnapshotJson: JSON.stringify({ Name: 'Test branch', City: 'Test city', Trn: '000000000000000' }),
      remittanceBankAccountSnapshotJson: JSON.stringify({
        BankName: 'Test bank',
        AccountNumber: '000011112222',
        CurrencyCode: 'AED',
      }),
    });
    expect(rows).toContainEqual({ label: 'Attention', value: 'Test Person, Buyer' });
    expect(rows).toContainEqual({ label: 'Pay to', value: 'Test bank · ****2222 · AED' });
    expect(JSON.stringify(rows)).not.toContain('000011112222');
    expect(maskTail('12')).toBe('****');
    expect(extrasReadback({ branchSnapshotJson: '{bad' })).toEqual([]);
  });
});

describe('customer credit notes (BE-006)', () => {
  const lines = [
    { id: 'l-1', serviceId: 's-1', description: 'Storage', uomCode: 'DAY', vatTypeId: 'vt', vatRateId: 'vr' },
    { id: 'l-2', description: 'Handling', uomCode: 'EA' },
  ] as unknown as FinLine[];
  it('needs a reason and one credited line', () => {
    expect(creditNoteProblem('', [{ id: 'l-1', quantity: '1', unitRate: '5' }])).toMatch(/reason/);
    expect(creditNoteProblem('x', [{ id: 'l-1', quantity: '0', unitRate: '5' }])).toMatch(/at least one/);
    expect(creditNoteProblem('x', [{ id: 'l-1', quantity: '-1', unitRate: '5' }])).toMatch(/zero or more/);
    expect(creditNoteProblem('x', [{ id: 'l-1', quantity: '2', unitRate: '5' }])).toBe(false);
  });
  it('builds lines tied to the invoice lines with their VAT', () => {
    const body = creditLinesBody(lines, [
      { id: 'l-1', quantity: '2', unitRate: '5' },
      { id: 'l-2', quantity: '0', unitRate: '1' },
    ]);
    expect(body).toEqual([
      expect.objectContaining({
        originalDocumentLineId: 'l-1',
        quantity: 2,
        unitRate: 5,
        vatTypeId: 'vt',
        vatRateId: 'vr',
        discountAmount: 0,
      }),
    ]);
    expect(canRestore('PriceReduction')).toBe(false);
    expect(canRestore('ErroneousInvoiceRebill')).toBe(true);
  });
});

describe('PO VAT codes (BE-002)', () => {
  it('flags a line code that differs from the order', () => {
    expect(mixedVatProblem('S5', [{ vatCode: 's5' }, { vatCode: '' }])).toBeUndefined();
    expect(mixedVatProblem('S5', [{ vatCode: 'Z0' }])).toMatch(/Line 1/);
    expect(mixedVatProblem('', [{ vatCode: 'S5' }])).toMatch(/order has none/);
  });
});

describe('blocked invoice copies (BE-159)', () => {
  it('turns the server codes into plain sentences', () => {
    const err = (detail: string) => new ProblemDetailsError({ title: 'Conflict', status: 409, detail });
    expect(
      blockedArtifactMessage(
        err(
          'UnsafeAnnexureArtifact: Historical document annexure failed safety validation and cannot be reprinted.',
        ),
      ),
    ).toMatch(/Print the invoice again/);
    expect(blockedArtifactMessage(err('UnsafeAnnexureArtifact: … cannot be shared externally.'))).toMatch(
      /cannot be shared/,
    );
    expect(blockedArtifactMessage(err('Something else'))).toBeUndefined();
  });
});
