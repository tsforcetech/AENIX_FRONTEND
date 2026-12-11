import { available, dryRunRequest, normalizeHandlingResult } from './charge-results';

describe('handling charge response union (oneOf)', () => {
  it('reads MultiUomHandlingChargesResponse by the charges array', () => {
    const r = normalizeHandlingResult({
      charges: [
        { id: 'c1', uomCode: 'KG', eligibleAmount: 10 },
        { id: 'c2', uomCode: 'PLT', eligibleAmount: 25 },
      ],
      totalAmount: 35,
      currencyCode: 'AED',
    });
    expect(r.multiUom).toBe(true);
    expect(r.charges.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(r).toMatchObject({ totalAmount: 35, currencyCode: 'AED' });
  });

  it('reads a single BillableCharge as one charge', () => {
    const r = normalizeHandlingResult({
      id: 'c1',
      chargeNumber: 'CHG-1',
      eligibleAmount: '12.50',
      currencyCode: 'AED',
    });
    expect(r.multiUom).toBe(false);
    expect(r.charges).toHaveLength(1);
    expect(r).toMatchObject({ totalAmount: '12.50', currencyCode: 'AED' });
  });

  it('does not mistake a non-array charges field for the multi shape', () => {
    expect(normalizeHandlingResult({ id: 'x', charges: 'n/a' }).multiUom).toBe(false);
    expect(normalizeHandlingResult(null).charges).toEqual([]);
  });
});

describe('reconciliation dry run', () => {
  it('always asks for a dry run', () => {
    expect(dryRunRequest('  check ', '')).toEqual({ reason: 'check', jobId: null, dryRun: true });
    expect(dryRunRequest('check', 'job-1')).toEqual({ reason: 'check', jobId: 'job-1', dryRun: true });
  });
});

describe('available amount', () => {
  it('prefers the server value', () => {
    expect(available({ eligibleAmount: 100, reservedAmount: 30, availableAmount: 55 }).amount).toBe(55);
  });
  it('falls back to eligible − allocated − reserved', () => {
    expect(
      available({
        eligibleQuantity: 10,
        reservedQuantity: 2,
        allocatedQuantity: 3,
        eligibleAmount: 100,
        reservedAmount: 20,
        allocatedAmount: 30,
      }),
    ).toEqual({ quantity: 5, amount: 50 });
  });
});
