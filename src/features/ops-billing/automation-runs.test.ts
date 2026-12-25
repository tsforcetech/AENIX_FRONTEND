import { describe, expect, it } from 'vitest';
import { hasMorePages, runBody, runItemsPath, runProblems, runTypeLabel, runsPath } from './automation-runs';

const f = {
  runType: 'ContractRecurring',
  billingPeriodStart: '2026-11-01',
  billingPeriodEnd: '2026-11-30',
  contractId: '',
  warehouseId: '',
  customerId: 'c1',
};

describe('billing automation runs', () => {
  it('builds contract paths', () => {
    expect(runsPath(2, 25)).toBe('/api/v1/billing/automation-runs?page=2&pageSize=25');
    expect(runItemsPath('r 1')).toBe('/api/v1/billing/automation-runs/r%201/items');
  });
  it('validates run type and period', () => {
    expect(runProblems(f)).toEqual([]);
    expect(runProblems({ ...f, runType: 'Other' })).toEqual(['Choose what to bill.']);
    expect(runProblems({ ...f, billingPeriodEnd: '2026-10-01' })).toEqual([
      'The period ends before it starts.',
    ]);
  });
  it('never sends a proration mode and nulls empty filters', () => {
    const b = runBody(f);
    expect(b).toEqual({
      runType: 'ContractRecurring',
      billingPeriodStart: '2026-11-01',
      billingPeriodEnd: '2026-11-30',
      contractId: null,
      warehouseId: null,
      customerId: 'c1',
    });
    expect(b).not.toHaveProperty('prorationPolicyMode');
  });
  it('labels and paging', () => {
    expect(runTypeLabel('WarehouseStorage')).toBe('Warehouse storage');
    expect(runTypeLabel('SomethingNew')).toBe('Something New');
    expect(hasMorePages(new Array(25), 25)).toBe(true);
    expect(hasMorePages([], 25)).toBe(false);
  });
});
