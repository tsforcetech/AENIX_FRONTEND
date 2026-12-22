import { contractFields } from '@/shared/contract/schema';
import { buyingLookupBody, costFields, costProblem, marginText, type CostChoice } from './line-cost-save';

const base: CostChoice = { vendorId: '', source: '', manualCost: '', reason: '' };
const pick = {
  rateCardId: 'bc-1',
  rateLineId: 'bl-1',
  rateVersion: 3,
  unitRate: 7.5,
  currency: 'AED',
  vendorId: 'v-9',
  vendorName: 'Fake Haulage LLC',
};

describe('saved line cost and planned vendor (BE-129/130/132)', () => {
  it('sends only the vendor when no cost is chosen', () => {
    expect(costFields(base, 'AED')).toEqual({ plannedVendorId: null });
    expect(costFields({ ...base, vendorId: 'v-1' }, 'AED')).toEqual({ plannedVendorId: 'v-1' });
  });

  it('sends a vendor rate with its card, line and version; the rate vendor becomes the planned vendor', () => {
    const f = costFields({ ...base, source: 'BuyingRate', pick }, 'AED');
    expect(f).toMatchObject({
      plannedVendorId: 'v-9',
      costSourceType: 'BuyingRate',
      estimatedUnitCost: 7.5,
      costRateCardId: 'bc-1',
      costRateLineId: 'bl-1',
      costRateVersion: 3,
    });
    const names = new Set(contractFields('AddQuotationLineRequest').map((x) => x.name));
    for (const k of Object.keys(f)) expect(names.has(k)).toBe(true);
  });

  it('needs a rate, or a cost and a reason for a typed cost', () => {
    expect(costProblem({ ...base, source: 'BuyingRate' })).toMatch(/vendor rate/);
    expect(costProblem({ ...base, source: 'Manual', manualCost: '' })).toMatch(/unit cost/);
    expect(costProblem({ ...base, source: 'Manual', manualCost: '5' })).toMatch(/reason/);
    expect(costProblem({ ...base, source: 'Manual', manualCost: '5', reason: 'Quote from vendor' })).toBe(
      undefined,
    );
    expect(costFields({ ...base, source: 'Manual', manualCost: '5', reason: ' Spot ' }, 'AED')).toMatchObject(
      {
        costSourceType: 'Manual',
        estimatedUnitCost: 5,
        costCurrency: 'AED',
        manualCostReason: 'Spot',
      },
    );
    expect(costFields({ ...base, source: 'StandardCost' }, 'AED')).toMatchObject({
      costSourceType: 'StandardCost',
      estimatedUnitCost: null,
    });
  });

  it('asks the buying lookup with the vendor (null = all vendors) and the contract fields', () => {
    const b = buyingLookupBody({
      serviceId: 's',
      vendorId: '',
      currency: 'AED',
      uom: 'PLT',
      date: '2026-12-21',
    });
    expect(b).toMatchObject({ rateType: 'Buying', vendorId: null, customerId: null, serviceId: 's' });
    const names = new Set(contractFields('RateLookupQuery').map((x) => x.name));
    for (const k of Object.keys(b)) expect(names.has(k)).toBe(true);
  });

  it('reads the server margin; none when the server gives none', () => {
    expect(marginText(25, 20)).toBe('Margin 25.00 · 20.0%');
    expect(marginText(-5, null)).toBe('Loss 5.00');
    expect(marginText(null, null)).toBeUndefined();
  });
});
