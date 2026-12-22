import { contractFields } from '@/shared/contract/schema';
import { currentPricing, quoteLineBody, quoteLinesEditable, quoteTotals, submitBlock } from './quote-lines';

const priced = {
  serviceId: 'svc-1',
  description: 'Storage',
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: 12.5,
  lineAmount: 125,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  isUnpriced: false,
  remarks: 'keep me',
};
const unpriced = {
  ...priced,
  unitSellingPrice: 0,
  lineAmount: 0,
  rateSourceType: 'UnpricedDraft',
  isUnpriced: true,
};

describe('quotation line edit (FE-INT-08)', () => {
  it('only drafts accept line changes', () => {
    expect(quoteLinesEditable('Draft')).toBe(true);
    for (const s of ['Submitted', 'Approved', 'Issued', 'Accepted', 'Cancelled'])
      expect(quoteLinesEditable(s)).toBe(false);
  });

  it('builds a complete AddQuotationLineRequest with the stamp (contract field set)', () => {
    const body = quoteLineBody(
      priced,
      {
        serviceId: 'svc-1',
        description: 'Storage',
        quantity: 4,
        unitOfMeasure: 'PLT',
        pricing: currentPricing(priced),
      },
      'AED',
      'stamp-1',
    );
    // Every key is a contract field and every required field is sent; the discount, planned vendor and
    // cost (cleared by the server when left out — Dec-21 delta) are sent back as they are.
    const fields = contractFields('AddQuotationLineRequest');
    const names = new Set(fields.map((f) => f.name));
    for (const k of Object.keys(body)) expect(names.has(k)).toBe(true);
    for (const f of fields.filter((x) => x.mustFill)) expect(Object.keys(body)).toContain(f.name);
    expect(body).toMatchObject({
      quantity: 4,
      unitSellingPrice: 12.5,
      rateSourceType: 'SellingNegotiated',
      rateCardId: 'rc-1',
      rateVersion: 2,
      concurrencyStamp: 'stamp-1',
      isUnpriced: false,
      manualPriceReason: null,
      remarks: 'keep me',
      pricingOverrideAuditId: null,
    });
  });

  it('sends a manual price with its trimmed reason', () => {
    const body = quoteLineBody(
      unpriced,
      {
        serviceId: 'svc-1',
        description: 'Handling',
        quantity: 1,
        unitOfMeasure: 'PLT',
        pricing: {
          unitSellingPrice: 40,
          rateSourceType: 'Manual',
          isUnpriced: false,
          manualPriceReason: '  Spot deal ',
        },
      },
      'AED',
      's',
    );
    expect(body).toMatchObject({
      rateSourceType: 'Manual',
      unitSellingPrice: 40,
      manualPriceReason: 'Spot deal',
      isUnpriced: false,
    });
  });

  it('an unpriced line is always sent with price 0 and no rate reference', () => {
    const body = quoteLineBody(
      priced,
      {
        serviceId: 'svc-1',
        description: 'x',
        quantity: 1,
        unitOfMeasure: 'PLT',
        pricing: { ...currentPricing(priced), isUnpriced: true },
      },
      'AED',
      's',
    );
    expect(body).toMatchObject({
      unitSellingPrice: 0,
      rateSourceType: 'UnpricedDraft',
      rateCardId: null,
      rateLineId: null,
      rateVersion: null,
      isUnpriced: true,
    });
  });

  it('keeps the priced subtotal separate from an incomplete total', () => {
    expect(quoteTotals([priced, unpriced])).toEqual({
      pricedSubtotal: 125,
      pricedCount: 1,
      unpricedCount: 1,
      complete: false,
    });
    expect(quoteTotals([priced, priced]).complete).toBe(true);
    expect(quoteTotals([]).complete).toBe(false);
  });

  it('blocks Submit with a clear message while a line is unpriced', () => {
    expect(submitBlock([])).toBe('Add at least one line before submitting.');
    expect(submitBlock([priced, unpriced])).toMatch(/^1 line is not priced yet/);
    expect(submitBlock([unpriced, unpriced])).toMatch(/^2 lines are not priced yet/);
    expect(submitBlock([priced])).toBeUndefined();
  });
});
