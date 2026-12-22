import { describe, expect, it } from 'vitest';
import {
  ageingSummary,
  blankLevel,
  bucketLabel,
  containerList,
  containersFromJson,
  daysUntil,
  lotDateProblem,
  packFormFrom,
  packFormProblems,
  packLevelsToSave,
  packSummary,
  palletSplitProblems,
  palletTotal,
  rangeProblem,
} from './stock-logic';
import { shelfLifeProblem, onHandText } from './ItemsPage';
import { shelfRuleValues } from './ShelfLifePage';
import { measureProblem } from './line-extras';

const lv = (uomCode: string, perParent = '') => ({ ...blankLevel(), uomCode, perParent });

describe('pack levels (BE-168)', () => {
  it('builds Base/Case/Pallet inputs with quantity per parent level', () => {
    const out = packLevelsToSave('pcs', {
      base: blankLevel(),
      case: lv('ctn', '24'),
      pallet: lv('PLT', '40'),
    });
    expect(out).toEqual([
      expect.objectContaining({ level: 1, levelType: 'Base', uomCode: 'PCS', quantityPerParentLevel: 1 }),
      expect.objectContaining({ level: 2, levelType: 'Case', uomCode: 'CTN', quantityPerParentLevel: 24 }),
      expect.objectContaining({ level: 3, levelType: 'Pallet', uomCode: 'PLT', quantityPerParentLevel: 40 }),
    ]);
    expect(packSummary(out)).toBe('1 PLT = 40 CTN · 1 CTN = 24 PCS');
  });

  it('skips empty levels and sends measurements as numbers or null', () => {
    const out = packLevelsToSave('KG', {
      base: { ...blankLevel(), netWeightKg: '1', grossWeightKg: '1.1' },
      case: blankLevel(),
      pallet: lv('PLT', '800'),
    });
    expect(out.map((l) => l.level)).toEqual([1, 3]);
    expect(out[0]).toMatchObject({ netWeightKg: 1, grossWeightKg: 1.1, cbm: null, barcode: null });
    expect(packSummary(out)).toBe('1 PLT = 800 KG');
  });

  it('reads saved levels back into the form', () => {
    const f = packFormFrom(
      [
        { level: 1, levelType: 'Base', uomCode: 'pcs', quantityPerParentLevel: 1 },
        { level: 2, levelType: 'Case', uomCode: 'CTN', quantityPerParentLevel: 12, grossWeightKg: 6.6 },
      ],
      'PCS',
    );
    expect(f.case).toMatchObject({ uomCode: 'CTN', perParent: '12', grossWeightKg: '6.6' });
    expect(f.pallet.uomCode).toBe('');
  });

  it('explains bad levels', () => {
    expect(packFormProblems('PCS', { base: blankLevel(), case: lv('PCS', '2'), pallet: lv('CTN') })).toEqual(
      expect.arrayContaining([
        'The case unit must differ from the base unit.',
        'Enter how many PCS one CTN holds.',
      ]),
    );
    expect(
      packFormProblems('PCS', {
        base: blankLevel(),
        case: { ...lv('CTN', '6'), netWeightKg: '5', grossWeightKg: '4' },
        pallet: blankLevel(),
      }),
    ).toEqual(['The gross weight of the case cannot be less than its net weight.']);
    expect(
      packFormProblems('PCS', { base: blankLevel(), case: lv('CTN', '6'), pallet: blankLevel() }),
    ).toEqual([]);
  });
});

describe('server quantities (BE-169)', () => {
  it('adds pallet equivalents and keeps null when no line has a pallet level', () => {
    expect(
      palletTotal([{ palletEquivalent: '1.5' }, { palletEquivalent: 0.25 }, { palletEquivalent: null }]),
    ).toBe(1.75);
    expect(palletTotal([{ palletEquivalent: null }])).toBeNull();
  });

  it('shows the server split for one line and the base total for several', () => {
    const b = (q: number, s: string) =>
      ({ physicalOnHand: q, displayQuantity: s }) as unknown as Parameters<typeof onHandText>[0][number];
    expect(onHandText([b(11364, '11 PLT + 33 CTN + 12 PCS')], 'PCS')).toBe('11 PLT + 33 CTN + 12 PCS');
    expect(onHandText([b(10, '10 PCS'), b(5, '5 PCS')], 'PCS')).toBe('15 PCS');
    expect(onHandText([], 'PCS')).toBe('—');
  });
});

describe('dates (BE-171/175)', () => {
  it('expiry must be after production; ranges run forwards', () => {
    expect(lotDateProblem('2026-12-01', '2026-12-01')).toMatch(/after the production/);
    expect(lotDateProblem('2026-12-01', '2027-01-01')).toBeUndefined();
    expect(rangeProblem('2026-12-10', '2026-12-01')).toBeDefined();
    expect(rangeProblem('2026-12-01', '')).toBeUndefined();
  });

  it('counts days to a date', () => {
    expect(daysUntil('2026-12-31', new Date(2026, 11, 21))).toBe(10);
    expect(daysUntil(null)).toBeNull();
  });

  it('checks shelf-life days', () => {
    expect(shelfLifeProblem('365', '180', '60')).toBeUndefined();
    expect(shelfLifeProblem('0', '', '')).toMatch(/above zero/);
    expect(shelfLifeProblem('30', '60', '')).toMatch(/cannot be more/);
    expect(shelfRuleValues('', '')).toEqual({ problem: expect.any(String) });
    expect(shelfRuleValues('90', '')).toEqual({ atReceipt: 90, atRelease: null });
  });
});

describe('pallet split (BE-174)', () => {
  it('pallets must add up to the counted quantity and codes must be unique', () => {
    expect(
      palletSplitProblems({ l1: 100 }, [
        { grnLineId: 'l1', palletCode: 'P1', quantity: '60' },
        { grnLineId: 'l1', palletCode: 'P2', quantity: '40' },
      ]),
    ).toEqual({});
    expect(
      palletSplitProblems({ l1: 100 }, [{ grnLineId: 'l1', palletCode: 'P1', quantity: '60' }]).l1,
    ).toMatch(/add up to 60/);
    expect(
      palletSplitProblems({ l1: 2, l2: 1 }, [
        { grnLineId: 'l1', palletCode: 'p1', quantity: '2' },
        { grnLineId: 'l2', palletCode: 'P1', quantity: '1' },
      ]).l2,
    ).toMatch(/twice/);
  });
});

describe('GRN details and measurements (BE-176/177)', () => {
  it('normalises container numbers', () => {
    expect(containerList(' msku1, TGHU2;msku1\n')).toEqual(['MSKU1', 'TGHU2']);
    expect(containersFromJson('["A","B"]')).toBe('A, B');
    expect(containersFromJson(null)).toBe('');
  });

  it('rejects negative or inverted weights', () => {
    expect(measureProblem({ netWeightKg: '-1' })).toMatch(/negative/);
    expect(measureProblem({ netWeightKg: '10', grossWeightKg: '9' })).toMatch(/less than net/);
    expect(measureProblem({ netWeightKg: '10', grossWeightKg: '11' })).toBeUndefined();
  });
});

describe('ageing (BE-184)', () => {
  it('groups by age band in order, folding first-receipt bands and keeping Unknown last', () => {
    const rows = [
      { ageBucket: '180+ Days', physicalOnHand: 1 },
      { ageBucket: 'Unknown', physicalOnHand: 2 },
      { ageBucket: 'FirstReceipt: 0-30 Days', physicalOnHand: 3 },
      { ageBucket: '0-30 Days', physicalOnHand: 4 },
      { ageBucket: '31-60 Days', physicalOnHand: '5' },
    ];
    expect(ageingSummary(rows)).toEqual([
      { bucket: '0-30 days', lots: 2, onHand: 7 },
      { bucket: '31-60 days', lots: 1, onHand: 5 },
      { bucket: '180+ days', lots: 1, onHand: 1 },
      { bucket: 'Unknown', lots: 1, onHand: 2 },
    ]);
    expect(bucketLabel(null)).toBe('Unknown');
  });
});
