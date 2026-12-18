import { describe, expect, it } from 'vitest';
import {
  conversionsToSave,
  daysUntil,
  formatSplit,
  packLevels,
  packProblems,
  packSummary,
  palletEquivalent,
  splitQty,
} from './packs';

const convs = [
  { productId: 'p1', fromUomCode: 'CTN', toUomCode: 'PCS', factor: 24 },
  { productId: 'p1', fromUomCode: 'PLT', toUomCode: 'PCS', factor: '960' },
  { productId: 'p2', fromUomCode: 'BOX', toUomCode: 'PCS', factor: 10 },
  { productId: null, fromUomCode: 'DOZ', toUomCode: 'PCS', factor: 12, isActive: false },
];

describe('pack levels', () => {
  it('builds levels for one item, largest first, base last', () => {
    expect(packLevels('p1', 'pcs', convs)).toEqual([
      { uom: 'PLT', perBase: 960 },
      { uom: 'CTN', perBase: 24 },
      { uom: 'PCS', perBase: 1 },
    ]);
  });

  it('reads a reverse conversion and ignores inactive, other items and expired ones', () => {
    const l = packLevels('p3', 'KG', [
      { productId: 'p3', fromUomCode: 'KG', toUomCode: 'BAG', factor: 0.02 },
      { productId: 'p3', fromUomCode: 'PLT', toUomCode: 'KG', factor: 2000, validTo: '2020-01-01' },
    ]);
    expect(l).toEqual([
      { uom: 'BAG', perBase: 50 },
      { uom: 'KG', perBase: 1 },
    ]);
  });

  it('prefers the item-specific conversion over a company-wide one', () => {
    const l = packLevels('p1', 'PCS', [
      { productId: null, fromUomCode: 'CTN', toUomCode: 'PCS', factor: 12 },
      { productId: 'p1', fromUomCode: 'CTN', toUomCode: 'PCS', factor: 24 },
    ]);
    expect(l[0]).toEqual({ uom: 'CTN', perBase: 24 });
  });

  it('splits and formats quantities', () => {
    const l = packLevels('p1', 'PCS', convs);
    expect(splitQty(12 * 960 + 35 * 24 + 4, l)).toEqual([
      { uom: 'PLT', n: 12 },
      { uom: 'CTN', n: 35 },
      { uom: 'PCS', n: 4 },
    ]);
    expect(formatSplit(48, l)).toBe('2 CTN');
    expect(formatSplit(0, l)).toBe('0 PCS');
    expect(formatSplit(7.5, [{ uom: 'KG', perBase: 1 }])).toBe('7.5 KG');
    expect(packSummary(l)).toBe('1 PLT = 40 CTN · 1 CTN = 24 PCS');
    expect(packSummary([{ uom: 'PCS', perBase: 1 }])).toBe('');
    expect(palletEquivalent(1440, l)).toBe(1.5);
    expect(palletEquivalent(10, [{ uom: 'PCS', perBase: 1 }])).toBeNull();
  });
});

describe('pack input', () => {
  it('saves every level as a direct conversion to the base unit', () => {
    expect(
      conversionsToSave('pcs', { caseUom: 'ctn', perCase: 24, palletUom: 'plt', perPallet: 40 }),
    ).toEqual([
      { fromUomCode: 'CTN', toUomCode: 'PCS', factor: 24 },
      { fromUomCode: 'PLT', toUomCode: 'PCS', factor: 960 },
    ]);
    expect(conversionsToSave('BAG', { palletUom: 'PLT', perPallet: 50 })).toEqual([
      { fromUomCode: 'PLT', toUomCode: 'BAG', factor: 50 },
    ]);
    expect(conversionsToSave('PCS', {})).toEqual([]);
  });

  it('checks the pack definition', () => {
    expect(packProblems('PCS', { caseUom: 'CTN', perCase: 24, palletUom: 'PLT', perPallet: 40 })).toEqual([]);
    expect(packProblems('PCS', { caseUom: 'PCS', perCase: 24 })).toContain(
      'The case unit must differ from the base unit.',
    );
    expect(packProblems('PCS', { caseUom: 'CTN', perCase: 1 })[0]).toMatch(/how many PCS one CTN holds/);
    expect(packProblems('PCS', { caseUom: 'CTN', perCase: 24, palletUom: 'CTN', perPallet: 4 })).toContain(
      'The pallet unit must differ from the other units.',
    );
  });

  it('counts days to a date', () => {
    const today = new Date(2026, 11, 18);
    expect(daysUntil('2026-12-28', today)).toBe(10);
    expect(daysUntil('2026-12-01T00:00:00', today)).toBe(-17);
    expect(daysUntil(null, today)).toBeNull();
  });
});
