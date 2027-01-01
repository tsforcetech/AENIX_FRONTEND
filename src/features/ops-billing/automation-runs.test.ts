import { describe, expect, it } from 'vitest';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import {
  ZERO_GUID,
  filterDenial,
  groupPreview,
  isPersistedRun,
  hasMorePages,
  isPreviewRun,
  outcomeLabel,
  runBody,
  runInputsKey,
  runItemsPath,
  runProblems,
  runTypeLabel,
  runsPath,
} from './automation-runs';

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
    const b = runBody(f, false);
    expect(b).toEqual({
      runType: 'ContractRecurring',
      billingPeriodStart: '2026-11-01',
      billingPeriodEnd: '2026-11-30',
      contractId: null,
      warehouseId: null,
      customerId: 'c1',
      dryRun: false,
    });
    expect(b).not.toHaveProperty('prorationPolicyMode');
  });
  it('sends dryRun for a preview and keys the inputs without it', () => {
    expect(runBody(f, true).dryRun).toBe(true);
    expect(runInputsKey(f)).toBe(runInputsKey({ ...f }));
    expect(runInputsKey(f)).not.toBe(runInputsKey({ ...f, billingPeriodEnd: '2026-11-29' }));
  });
  it('reads a preview answer and groups candidates by outcome in contract order', () => {
    expect(isPreviewRun({ isPreview: true, status: 'Preview' })).toBe(true);
    expect(isPreviewRun({ status: 'Preview' })).toBe(true);
    expect(isPreviewRun({ isPreview: false, status: 'Completed' })).toBe(false);
    expect(isPreviewRun(undefined)).toBe(false);
    const c = (outcome: string, id: string) => ({
      sourceEntityType: 'BillingObligation',
      sourceEntityId: id,
      outcome,
    });
    const g = groupPreview([
      c('AlreadyProcessed', 'a'),
      c('Mystery', 'm'),
      c('EligibleCandidate', 'b'),
      c('EligibleCandidate', 'c'),
    ]);
    expect(g.map((x) => [x.outcome, x.rows.length])).toEqual([
      ['EligibleCandidate', 2],
      ['AlreadyProcessed', 1],
      ['Mystery', 1],
    ]);
    expect(g[0]!.label).toBe('Would be charged');
    expect(outcomeLabel('MissingConfiguration')).toBe('Missing set-up');
    expect(groupPreview(null)).toEqual([]);
  });
  it('labels and paging', () => {
    expect(runTypeLabel('WarehouseStorage')).toBe('Warehouse storage');
    expect(runTypeLabel('SomethingNew')).toBe('Something New');
    expect(hasMorePages(new Array(25), 25)).toBe(true);
    expect(hasMorePages([], 25)).toBe(false);
  });
  it('sends only the filters the run type reads, and dryRun explicitly both ways (DEC30-CHK)', () => {
    const all = { ...f, contractId: 'k1', warehouseId: 'w1', customerId: 'c1' };
    expect(runBody(all, true)).toMatchObject({
      contractId: 'k1',
      warehouseId: null,
      customerId: 'c1',
      dryRun: true,
    });
    expect(runBody({ ...all, runType: 'WarehouseStorage' }, false)).toMatchObject({
      contractId: null,
      warehouseId: 'w1',
      customerId: 'c1',
      dryRun: false,
    });
    expect(runBody({ ...all, runType: 'HandlingOperational' }, true)).toMatchObject({
      contractId: null,
      warehouseId: null,
      customerId: 'c1',
      dryRun: true,
    });
    expect(Object.keys(runBody(f, false))).toContain('dryRun');
  });
  it('never treats a preview as a stored run or asks for its items', () => {
    expect(isPersistedRun({ id: ZERO_GUID, status: 'Completed' })).toBe(false);
    expect(isPersistedRun({ id: 'r1', status: 'Preview' })).toBe(false);
    expect(isPersistedRun({ id: 'r1', status: 'Completed', isPreview: true })).toBe(false);
    expect(isPersistedRun({ id: 'r1', status: 'Completed' })).toBe(true);
    expect(() => runItemsPath(ZERO_GUID)).toThrow();
  });
  it("names a refused filter only for the server's filter denials", () => {
    const p = (status: number, detail: string) => new ProblemDetailsError({ status, detail });
    expect(filterDenial(p(403, 'Access denied for requested contract.'))).toBe('contract');
    expect(filterDenial(p(403, 'Access denied for requested customer.'))).toBe('customer');
    expect(filterDenial(p(403, 'Initiating user lacks permission.'))).toBeUndefined();
    expect(filterDenial(p(400, 'Access denied for requested warehouse.'))).toBeUndefined();
  });
});
