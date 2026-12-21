import { contractFields } from '@/shared/contract/schema';
import {
  discountFields,
  discountProblem,
  documentDiscountText,
  hasServerTotals,
  lineDiscountText,
  serverTotalRows,
} from './discounts';
import { keptLineFields } from './quote-lines';

const doc = {
  currency: 'AED',
  subTotal: 1000,
  lineDiscountTotal: 100,
  documentDiscount: 45,
  documentDiscountType: 'Percent',
  documentDiscountValue: 5,
  netBeforeVat: 855,
  vatAmount: 42.75,
  grandTotal: 897.75,
  hasUnresolvedVat: false,
};

describe('commercial discounts and server totals (BE-144/146/151)', () => {
  it('shows the server totals block as returned, discount rows only when used', () => {
    expect(hasServerTotals(doc)).toBe(true);
    expect(hasServerTotals({ currency: 'AED' })).toBe(false);
    const rows = serverTotalRows(doc);
    expect(rows.map((r) => r.label)).toEqual([
      'Sub total',
      'Line discounts',
      'Document discount (5%)',
      'Net before VAT',
      'VAT',
      'Total (AED)',
    ]);
    expect(rows.at(-1)!.value).toMatch(/897\.75/);
    const plain = serverTotalRows({ ...doc, lineDiscountTotal: 0, documentDiscount: 0 });
    expect(plain.map((r) => r.label)).toEqual(['Sub total', 'Net before VAT', 'VAT', 'Total (AED)']);
  });

  it('marks VAT as incomplete when the server says so', () => {
    const rows = serverTotalRows({ ...doc, hasUnresolvedVat: true });
    expect(rows.find((r) => r.label === 'VAT')!.value).toBe('Not set on some services');
    expect(rows.at(-1)!.label).toBe('Total (AED, VAT incomplete)');
  });

  it('reads line and document discounts', () => {
    expect(
      lineDiscountText({ discountType: 'Percent', discountValue: 10, discountAmount: 12.5 }, 'AED'),
    ).toMatch(/^10% · AED 12\.50$/);
    expect(lineDiscountText({ discountType: 'Amount', discountValue: 5, discountAmount: 5 }, 'AED')).toBe(
      'AED 5.00',
    );
    expect(lineDiscountText({ discountAmount: 0 }, 'AED')).toBeUndefined();
    expect(
      documentDiscountText({ currency: 'AED', documentDiscountType: 'Amount', documentDiscountValue: 50 }),
    ).toBe('AED 50.00');
  });

  it('checks a typed discount and builds contract fields without percent/amount conflicts', () => {
    expect(discountProblem('Percent', '120')).toMatch(/100/);
    expect(discountProblem('Amount', '-1')).toMatch(/zero or more/);
    expect(discountProblem('Amount', '200', 100)).toMatch(/more than the line/);
    expect(discountProblem('Percent', '')).toBeUndefined();
    expect(discountFields('Percent', '10')).toEqual({
      discountType: 'Percent',
      discountValue: 10,
      discountPercent: null,
      discountAmount: null,
    });
    expect(discountFields('Percent', '')).toMatchObject({ discountType: null, discountValue: null });
    const names = new Set(contractFields('AddQuotationLineRequest').map((f) => f.name));
    for (const k of Object.keys(discountFields('Amount', '5'))) expect(names.has(k)).toBe(true);
  });

  it('keeps the discount, vendor and visible cost on a line edit (the server clears what is left out)', () => {
    expect(
      keptLineFields({
        serviceId: 's',
        description: 'd',
        quantity: 1,
        unitOfMeasure: 'PLT',
        unitSellingPrice: 10,
        discountType: null,
        discountAmount: 7,
        plannedVendorId: 'v-1',
        costSourceType: 'BuyingRate',
        estimatedUnitCost: 6,
        costCurrency: 'AED',
        costRateCardId: 'bc-1',
        costRateLineId: 'bl-1',
        costRateVersion: 1,
      }),
    ).toMatchObject({
      discountType: 'Amount',
      discountValue: 7,
      plannedVendorId: 'v-1',
      costSourceType: 'BuyingRate',
      estimatedUnitCost: 6,
      costRateLineId: 'bl-1',
    });
    // Masked cost (costVisible false → nulls) is not sent, so the server keeps the hidden figure.
    expect(
      keptLineFields({
        serviceId: 's',
        description: 'd',
        quantity: 1,
        unitOfMeasure: 'PLT',
        unitSellingPrice: 1,
      }),
    ).not.toHaveProperty('costSourceType');
  });
});
