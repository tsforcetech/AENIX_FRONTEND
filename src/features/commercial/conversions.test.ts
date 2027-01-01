import { describe, expect, it } from 'vitest';
import schemas from '@/shared/contract/schemas.json';
import {
  contractSelections,
  conversionKey,
  conversionScope,
  restartConversion,
  settleConversion,
  defaultServiceDate,
  jobFromContractBody,
  jobFromSalesOrderExtra,
  salesOrderFromContractBody,
} from './conversions';

type Schema = { required?: string[]; properties: Record<string, { items?: { $ref?: string } }> };
const S = (schemas as unknown as { schemas: Record<string, Schema> }).schemas;
const keysOf = (name: string) => Object.keys(S[name]!.properties).sort();
const requiredOf = (name: string) => [...(S[name]!.required ?? [])].sort();

const input = {
  contractId: 'con-1',
  number: 'JOB-1',
  date: '2026-12-25',
  effectiveServiceDate: '2027-01-02',
  idempotencyKey: 'k-1',
  lines: [{ contractLineId: 'cl-1', orderedQuantity: 3 }],
};

describe('GAP-A conversion request bodies', () => {
  it('job from contract sends exactly the published keys', () => {
    const b = jobFromContractBody(input);
    for (const k of requiredOf('CreateJobFromContractRequest')) expect(b).toHaveProperty(k);
    expect(Object.keys(b).every((k) => keysOf('CreateJobFromContractRequest').includes(k))).toBe(true);
    expect(Object.keys(b.lines[0]!).sort()).toEqual(requiredOf('ContractJobLineSelectionRequest'));
    expect(b).toMatchObject({ contractId: 'con-1', jobNumber: 'JOB-1', effectiveServiceDate: '2027-01-02' });
    expect(b.lines[0]).toMatchObject({ contractLineId: 'cl-1', orderedQuantity: 3 });
  });

  it('sales order from contract sends exactly the published keys', () => {
    const b = salesOrderFromContractBody({ ...input, number: 'SO-1' });
    for (const k of requiredOf('PrepareSalesOrderFromContractRequest')) expect(b).toHaveProperty(k);
    expect(Object.keys(b).every((k) => keysOf('PrepareSalesOrderFromContractRequest').includes(k))).toBe(
      true,
    );
    expect(Object.keys(b.lines[0]!).sort()).toEqual(requiredOf('ContractLineSelectionRequest'));
    expect(b).toMatchObject({ orderNumber: 'SO-1', orderDate: '2026-12-25' });
    expect(b.lines[0]).toMatchObject({ expectedServiceDate: '2027-01-02' });
  });

  it('job from sales order extras plus the dialog fields cover every required key', () => {
    const shown = ['jobNumber', 'jobDate', 'plannedStartUtc', 'plannedCompletionUtc', 'priority', 'remarks'];
    const keys = [...shown, ...Object.keys(jobFromSalesOrderExtra('so-1', 'k'))].sort();
    expect(keys).toEqual(requiredOf('CreateJobFromSalesOrderRequest'));
    expect(jobFromSalesOrderExtra('so-1', 'k')).toMatchObject({
      salesOrderId: 'so-1',
      lineAllocations: null,
    });
  });

  it('parses per-line quantities', () => {
    expect(
      contractSelections([
        { contractLineId: 'a', quantity: '2.5' },
        { contractLineId: 'b', quantity: '' },
        { contractLineId: 'c', quantity: '0' },
      ]),
    ).toEqual({ ok: true, lines: [{ contractLineId: 'a', orderedQuantity: 2.5 }] });
    expect(contractSelections([{ contractLineId: 'a', quantity: 'x' }])).toEqual({
      ok: false,
      error: 'Line 1: enter a valid quantity.',
    });
    expect(contractSelections([{ contractLineId: 'a', quantity: ' ' }]).ok).toBe(false);
  });

  it('keeps the suggested service date inside the contract period', () => {
    expect(defaultServiceDate('2026-12-25', '2027-01-01', '2027-12-31')).toBe('2027-01-01');
    expect(defaultServiceDate('2028-01-05', '2027-01-01', '2027-12-31')).toBe('2027-12-31');
    expect(defaultServiceDate('2027-06-01', '2027-01-01', '2027-12-31')).toBe('2027-06-01');
  });
});

describe('conversion idempotency keys (DEC30-CHK, FE-07)', () => {
  it('keeps one key per source until the server confirms, and changes it only on request', () => {
    const a = conversionScope('contract-job', 'con-1');
    const b = conversionScope('contract-so', 'con-1');
    const k1 = conversionKey(a);
    expect(conversionKey(a)).toBe(k1); // reopened after a lost answer: same key
    expect(conversionKey(b)).not.toBe(k1); // another conversion kind has its own
    const k2 = restartConversion(a); // explicit "start a separate conversion"
    expect(k2).not.toBe(k1);
    expect(conversionKey(a)).toBe(k2);
    settleConversion(a); // created: the next conversion is a new one
    expect(conversionKey(a)).not.toBe(k2);
  });
});
