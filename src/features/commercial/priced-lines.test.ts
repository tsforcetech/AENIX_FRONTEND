import { describe, expect, it } from 'vitest';
import { blankLine, editedCost, lineRules, linePricing, marginLines, type PricedLine } from './PricedLines';
import { marginTotals } from './line-cost';

const line = (p: Partial<PricedLine>): PricedLine => ({
  ...blankLine(),
  serviceId: 'svc-1',
  description: 'Storage',
  uom: 'PLT',
  quantity: '2',
  ...p,
});
const agreed = {
  isMatch: true,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  unitRate: 12.5,
};

describe('priced lines (QUOTE-FAST)', () => {
  it('uses the service standard price when no agreed rate is found', () => {
    const l = line({ std: 4.5, found: { isMatch: false, candidates: [] } as never });
    expect(linePricing(l)).toMatchObject({
      unitSellingPrice: 4.5,
      rateSourceType: 'StandardServicePrice',
      rateCardId: null,
      manualPriceReason: null,
    });
  });

  it('prefers the agreed rate over the standard price', () => {
    const l = line({ std: 4.5, found: agreed as never });
    expect(linePricing(l)).toMatchObject({ unitSellingPrice: 12.5, rateSourceType: 'SellingNegotiated' });
  });

  it('sends a default reason with a typed-over price', () => {
    const l = line({ found: agreed as never, mode: 'manual', manualPrice: '11' });
    expect(linePricing(l)).toMatchObject({
      unitSellingPrice: 11,
      rateSourceType: 'Manual',
      manualPriceReason: 'Edited from rate 12.50',
    });
    expect(linePricing({ ...l, reason: ' Volume deal ' }).manualPriceReason).toBe('Volume deal');
    expect(lineRules([l], false)['lines.0.manualPriceReason']).toBeUndefined();
  });

  it('uses a typed unit cost for the margin and ignores invalid input', () => {
    expect(editedCost(line({ cost: '50' }))).toBe(50);
    expect(editedCost(line({ cost: '' }))).toBeUndefined();
    expect(editedCost(line({ cost: '-1' }))).toBeUndefined();
    const ls = marginLines([line({ found: agreed as never, cost: '5' })]);
    expect(marginTotals(ls, undefined, 'AED', '2026-12-17')).toMatchObject({ revenue: 25, margin: 15 });
  });
});
