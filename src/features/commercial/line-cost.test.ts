import { describe, expect, it } from 'vitest';
import { estimateCost, margin, marginTotals, toCostBasis } from './line-cost';

const card = (over: Record<string, unknown>, lines: Record<string, unknown>[]) => ({
  status: 'Active',
  currency: 'AED',
  vendorName: 'Vendor A',
  effectiveFrom: '2026-01-01',
  effectiveTo: null,
  lines,
  ...over,
});
const basis = toCostBasis(
  [
    card({}, [{ serviceId: 's1', unitOfMeasure: 'TRIP', unitRate: '120', status: 'Active' }]),
    card({ vendorName: 'Vendor B' }, [{ serviceId: 's1', unitOfMeasure: 'TRIP', unitRate: 100 }]),
    card({ vendorName: 'Old', effectiveTo: '2026-02-01' }, [
      { serviceId: 's1', unitOfMeasure: 'TRIP', unitRate: 50 },
    ]),
    card({ status: 'Draft', vendorName: 'Draft' }, [
      { serviceId: 's1', unitOfMeasure: 'TRIP', unitRate: 10 },
    ]),
    card({ currency: 'USD', vendorName: 'USD' }, [{ serviceId: 's1', unitOfMeasure: 'TRIP', unitRate: 5 }]),
  ],
  [
    { id: 's1', standardCost: 90, currencyCode: 'AED' },
    { id: 's2', standardCost: '40.5', currencyCode: 'AED' },
    { id: 's3', standardCost: null },
  ],
);

describe('estimated cost', () => {
  it('takes the lowest active, effective vendor rate in the same currency and unit', () => {
    const e = estimateCost(basis, 's1', 'TRIP', 'AED', '2026-12-17');
    expect(e).toMatchObject({ unitCost: 100, source: 'vendor' });
    expect(e?.label).toContain('Lowest of 2 vendor rates');
    expect(e?.label).toContain('Vendor B');
  });
  it('uses an expired rate only inside its dates', () => {
    expect(estimateCost(basis, 's1', 'TRIP', 'AED', '2026-01-15')?.unitCost).toBe(50);
  });
  it('falls back to the service standard cost, then to nothing', () => {
    expect(estimateCost(basis, 's2', 'KG', 'AED', '2026-12-17')).toMatchObject({
      unitCost: 40.5,
      source: 'standard',
    });
    expect(estimateCost(basis, 's2', 'KG', 'USD', '2026-12-17')).toBeUndefined();
    expect(estimateCost(basis, 's3', 'KG', 'AED', '2026-12-17')).toBeUndefined();
    expect(estimateCost(undefined, 's1', 'TRIP', 'AED', '2026-12-17')).toBeUndefined();
  });
  it('a different unit does not match a vendor rate', () => {
    expect(estimateCost(basis, 's1', 'KG', 'AED', '2026-12-17')).toMatchObject({
      source: 'standard',
      unitCost: 90,
    });
  });
});

describe('margin', () => {
  it('computes margin and percentage of the selling amount', () => {
    expect(margin(200, 150)).toEqual({ cost: 150, margin: 50, pct: 25 });
    expect(margin(100, 130).margin).toBe(-30);
    expect(margin(0, 10).pct).toBeUndefined();
  });
  it('totals only lines with a price and a cost, counting the rest as missing', () => {
    const t = marginTotals(
      [
        { serviceId: 's1', uom: 'TRIP', quantity: 2, amount: 300 },
        { serviceId: 's2', uom: 'KG', quantity: 10, amount: undefined },
        { serviceId: 's3', uom: 'KG', quantity: 1, amount: 50 },
        { serviceId: '', uom: '', quantity: 1, amount: undefined },
      ],
      basis,
      'AED',
      '2026-12-17',
    );
    expect(t).toMatchObject({ revenue: 300, cost: 200, margin: 100, missing: 2, counted: 1 });
    expect(t.pct).toBeCloseTo(33.333, 2);
  });
});
