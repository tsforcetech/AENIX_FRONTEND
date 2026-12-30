import { describe, expect, it } from 'vitest';
import {
  groupPreview,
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
});
