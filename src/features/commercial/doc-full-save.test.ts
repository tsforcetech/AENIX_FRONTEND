import { describe, expect, it } from 'vitest';
import {
  blankDetails,
  detailRules,
  detailsOf,
  packageFullLine,
  quotationFullBody,
  quoteFullLine,
  savedRow,
  soFullLine,
  sourceLinkedFullLine,
} from './doc-full-save';
import { blankLine, type PricedLine } from './PricedLines';

const COST_KEYS = [
  'costSourceType',
  'estimatedUnitCost',
  'costCurrency',
  'costRateCardId',
  'costRateLineId',
  'costRateVersion',
  'manualCostReason',
];

const saved = (extra: Record<string, unknown> = {}) => ({
  id: 'ql-1',
  serviceId: 'svc-1',
  description: 'Pallet storage',
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: 12.5,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  isUnpriced: false,
  remarks: null,
  ...extra,
});

const manualRow = (): PricedLine => ({
  ...blankLine(),
  serviceId: 'svc-2',
  description: 'Shrink wrap',
  quantity: '4',
  uom: 'PLT',
  mode: 'manual',
  manualPrice: '3',
  reason: 'One-off',
});

describe('quotation full line', () => {
  it('keeps a saved line by id with its saved price; omits all seven cost fields when cost is unchanged', () => {
    const row = savedRow(
      saved({
        costSourceType: 'StandardCost',
        estimatedUnitCost: null, // masked by the server — must not be sent back
        costCurrency: null,
        plannedVendorId: 'v-1',
        discountType: 'Percent',
        discountValue: 10,
      }),
    );
    const b = quoteFullLine(row, 'AED');
    expect(b).toMatchObject({
      id: 'ql-1',
      unitSellingPrice: 12.5,
      rateSourceType: 'SellingNegotiated',
      rateCardId: 'rc-1',
      rateVersion: 2,
      // The quotation server takes the discount as sent: the saved one goes back.
      discountType: 'Percent',
      discountValue: 10,
      plannedVendorId: 'v-1',
    });
    for (const k of COST_KEYS) expect(b).not.toHaveProperty(k);
    // Unchanged charge metadata is left out (null would keep it anyway).
    expect(b).not.toHaveProperty('chargeKind');
  });

  it('a new row has id null and sends a chosen cost', () => {
    const row = {
      ...manualRow(),
      details: {
        ...blankDetails(),
        cost: { vendorId: '', source: 'StandardCost' as const, manualCost: '', reason: '' },
      },
    };
    const b = quoteFullLine(row, 'AED');
    expect(b).toMatchObject({
      id: null,
      rateSourceType: 'Manual',
      unitSellingPrice: 3,
      manualPriceReason: 'One-off',
      costSourceType: 'StandardCost',
    });
  });

  it('sends changed charge metadata; an emptied text is sent as "" so the server clears it', () => {
    const row = savedRow(
      saved({ chargeKind: 'Recurring', rateDisplayText: 'AED 50 / pallet', chargingPeriod: 'Monthly' }),
    );
    row.details = { ...row.details!, chargeKind: 'OneTime', rateDisplayText: '', minimumCharge: '250' };
    expect(quoteFullLine(row, 'AED')).toMatchObject({
      chargeKind: 'OneTime',
      rateDisplayText: '',
      minimumCharge: 250,
      chargingPeriod: 'Monthly',
    });
  });

  it('a customer default discount is applied only when chosen and no discount is typed', () => {
    const row = { ...manualRow(), details: { ...blankDetails(), useDefault: 'Customer' } };
    expect(quoteFullLine(row, 'AED')).toMatchObject({
      applyDefaultDiscount: true,
      defaultDiscountSource: 'Customer',
    });
  });

  it('a package line goes back unchanged, without rate card, discount or cost', () => {
    const b = packageFullLine(
      saved({ rateSourceType: 'ServicePackage', unitSellingPrice: 0, discountType: 'Percent' }),
    );
    expect(b).toMatchObject({
      id: 'ql-1',
      rateSourceType: 'ServicePackage',
      rateCardId: null,
      unitSellingPrice: 0,
    });
    expect(b).not.toHaveProperty('discountType');
    for (const k of COST_KEYS) expect(b).not.toHaveProperty(k);
  });

  it('the body carries one stamp and the complete line collection (removed lines are left out)', () => {
    const b = quotationFullBody({
      header: { currency: 'AED' },
      rows: [savedRow(saved()), manualRow()],
      packages: [],
      currency: 'AED',
      concurrencyStamp: 'qs-1',
    });
    expect(b.concurrencyStamp).toBe('qs-1');
    expect(b).toMatchObject({ commercialTerms: null, remarks: null });
    expect((b.lines as { id: string | null }[]).map((l) => l.id)).toEqual(['ql-1', null]);
  });
});

describe('sales-order full line', () => {
  const soSaved = {
    ...saved({ id: 'sol-1', discountType: 'Percent', discountValue: 5, plannedVendorId: 'v-1' }),
    billingProfileId: 'bp-1',
    executionMethodCode: null,
    transportMode: 'Road',
    expectedServiceDate: '2026-12-31',
  };

  it('omits discount, vendor, project, site and cost when unchanged (null would keep them anyway)', () => {
    const row = savedRow(soSaved);
    const b = soFullLine(row, { id: 'sol-1', saved: soSaved, currency: 'AED', expectedServiceDate: null });
    expect(b).toMatchObject({
      id: 'sol-1',
      orderedQuantity: 10,
      billingProfileId: 'bp-1',
      transportMode: 'Road',
    });
    for (const k of ['discountType', 'plannedVendorId', 'customerProjectId', 'warehouseId', ...COST_KEYS])
      expect(b).not.toHaveProperty(k);
  });

  it('a removed discount is sent as 0 %', () => {
    const row = savedRow(soSaved);
    row.details = { ...row.details!, discountValue: '' };
    expect(
      soFullLine(row, { id: 'sol-1', saved: soSaved, currency: 'AED', expectedServiceDate: null }),
    ).toMatchObject({
      discountType: 'Percent',
      discountValue: 0,
    });
  });

  it('a source-linked line is sent with its saved commercial fields only', () => {
    expect(
      sourceLinkedFullLine({
        id: 'sol-9',
        serviceId: 'svc-1',
        orderedQuantity: 3,
        unitOfMeasure: 'PLT',
        unitSellingPrice: 10,
        isUnpriced: false,
      }),
    ).toEqual({
      id: 'sol-9',
      serviceId: 'svc-1',
      description: null,
      orderedQuantity: 3,
      unitOfMeasure: 'PLT',
      unitSellingPrice: 10,
      isUnpriced: false,
    });
  });
});

describe('line details', () => {
  it('reads a legacy discount with no type as an amount', () => {
    expect(detailsOf({ ...saved(), discountAmount: 7 })).toMatchObject({
      discountType: 'Amount',
      discountValue: '7',
    });
  });

  it('refuses what the server cannot do: clearing a saved minimum charge, vendor or project', () => {
    const row = savedRow(saved({ minimumCharge: 100, plannedVendorId: 'v-1', customerProjectId: 'p-1' }));
    row.details = {
      ...row.details!,
      minimumCharge: '',
      projectId: '',
      cost: { ...row.details!.cost, vendorId: '' },
    };
    const r = detailRules([row], { costVisible: false, charge: true });
    expect(Object.keys(r).sort()).toEqual([
      'lines.0.customerProjectId',
      'lines.0.minimumCharge',
      'lines.0.plannedVendorId',
    ]);
  });
});
