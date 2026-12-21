import { describe, expect, it } from 'vitest';
import {
  asList,
  billingState,
  canGenerateCharge,
  categoryLabel,
  categoryOptions,
  classification,
  exceptionLabel,
  multiSiteBody,
  multiSiteProblems,
  periodRowBalanced,
  reconIssues,
  siteTotals,
  type MultiSiteInput,
  type PeriodRow,
  type ReconRun,
} from './delta-api';
import { DOC_KINDS, DOC_LISTS, docListQuery, isDocKind } from './doc-lists';

const input: MultiSiteInput = {
  customerId: 'c1',
  customerProjectId: 'p1',
  periodStart: '2027-06-01',
  periodEnd: '2027-06-30',
  direction: 'CustomerCharge',
  taxProfileId: 'vat-5',
  presentationMode: 'ConsolidatedWithBreakdown',
  sites: [
    { warehouseId: 'a', measurementSource: 'ActualPalletPosition' },
    { warehouseId: 'b', measurementSource: 'VendorDailyPalletStatement' },
  ],
};

describe('BE-185 multi-site storage', () => {
  it('accepts a complete request and defaults to a preview that saves nothing', () => {
    expect(multiSiteProblems(input)).toEqual([]);
    const body = multiSiteBody(input, false);
    expect(body.persistRun).toBe(false);
    expect(body.overrideApproved).toBe(false);
    expect(body.sites).toEqual([
      { warehouseId: 'a', measurementSource: 'ActualPalletPosition' },
      { warehouseId: 'b', measurementSource: 'VendorDailyPalletStatement' },
    ]);
    expect(multiSiteBody(input, true).persistRun).toBe(true);
  });

  it('never sends without VAT, a project, a valid period or with a warehouse twice', () => {
    expect(multiSiteProblems({ ...input, taxProfileId: '' })).toContain(
      'Choose the VAT rate. VAT is never assumed to be zero.',
    );
    expect(multiSiteProblems({ ...input, customerProjectId: '' })).toContain('Choose the customer project.');
    expect(multiSiteProblems({ ...input, periodEnd: '2027-05-01' })).toContain(
      'The period ends before it starts.',
    );
    expect(
      multiSiteProblems({
        ...input,
        sites: [
          { warehouseId: 'a', measurementSource: 'ActualPalletPosition' },
          { warehouseId: 'a', measurementSource: 'EquivalentPallet' },
        ],
      }),
    ).toContain('Each warehouse can appear only once.');
    expect(multiSiteProblems({ ...input, sites: [{ warehouseId: '', measurementSource: '' }] })).toContain(
      'Add at least one warehouse.',
    );
  });

  it('adds the per-site amounts (handoff example 100+200+225+150 = 675 net, 33.75 VAT)', () => {
    const sites = [100, 200, 225, 150].map((n) => ({
      netAmount: n,
      vatAmount: n * 0.05,
      grossAmount: n * 1.05,
    }));
    expect(siteTotals(sites)).toEqual({ net: 675, vat: 33.75, gross: 708.75 });
    expect(siteTotals(null)).toEqual({ net: 0, vat: 0, gross: 0 });
  });
});

describe('BE-183 period statement', () => {
  const row = {
    openingQuantity: 10,
    receivedQuantity: 50,
    releasedQuantity: 25,
    transferNetQuantity: 5,
    adjustmentNetQuantity: 0,
    closingQuantity: 40,
  } as PeriodRow;
  it('checks opening + received − released + transfers + adjustments = closing', () => {
    expect(periodRowBalanced(row)).toBe(true);
    expect(periodRowBalanced({ ...row, closingQuantity: 41 })).toBe(false);
  });
  it('treats a single object as a one-row list', () => {
    expect(asList(row)).toEqual([row]);
    expect(asList([row, row])).toHaveLength(2);
    expect(asList(null)).toEqual([]);
  });
});

describe('BE-178 receiving exceptions', () => {
  it('uses plain labels, never raw codes', () => {
    expect(exceptionLabel('PalletizationNewPallet')).toBe('Palletisation on a new pallet');
    expect(exceptionLabel('SomethingNew')).toBe('Something New');
    expect(billingState('UnmappedService').label).toBe('No service mapped');
    expect(billingState('LinkedToJobService').tone).toBe('success');
  });
  it('offers a charge only once and never for non-billable exceptions', () => {
    expect(canGenerateCharge({ billingEligibilityStatus: 'Pending', linkedBillableChargeId: null })).toBe(
      true,
    );
    expect(canGenerateCharge({ billingEligibilityStatus: 'MissingRate', linkedBillableChargeId: null })).toBe(
      true,
    );
    expect(canGenerateCharge({ billingEligibilityStatus: 'Pending', linkedBillableChargeId: 'c' })).toBe(
      false,
    );
    expect(canGenerateCharge({ billingEligibilityStatus: 'NonBillable', linkedBillableChargeId: null })).toBe(
      false,
    );
  });
});

describe('BE-047 discrepancy categories', () => {
  const cats = [
    { code: 'ConfirmedTransitLoss', direction: 'Outbound', description: 'Confirmed loss in transit' },
  ];
  it('labels by description and sends the code', () => {
    expect(categoryOptions(cats)).toEqual([
      { value: 'ConfirmedTransitLoss', label: 'Confirmed loss in transit' },
    ]);
    expect(categoryLabel(cats, 'ConfirmedTransitLoss')).toBe('Confirmed loss in transit');
    expect(categoryLabel(cats, 'ShortShipped')).toBe('Short Shipped');
  });
});

describe('BE-182 reconciliation', () => {
  it('counts every difference except matches', () => {
    const run = {
      matchedCount: 5,
      shortageCount: 1,
      excessCount: 2,
      statusMismatchCount: 0,
      missingInternalCount: 1,
      missingExternalCount: 3,
    } as ReconRun;
    expect(reconIssues(run)).toBe(7);
    expect(classification('MissingInExternalStatement').label).toBe('Not on their statement');
  });
});

describe('BE-045 document lists', () => {
  it('has the eight kinds with their list permission', () => {
    expect(DOC_KINDS).toHaveLength(8);
    expect(DOC_LISTS.grns.permission).toBe('grn_view');
    expect(DOC_LISTS['stock-counts'].permission).toBe('stock_inquiry');
    expect(isDocKind('pods')).toBe(true);
    expect(isDocKind('invoices')).toBe(false);
  });
  it('builds the server query without empty values', () => {
    expect(
      docListQuery('grns', { documentNumber: ' GRN-1 ', customerId: 'c', page: 0, pageSize: 25 }),
    ).toEqual({
      warehouseId: undefined,
      customerId: 'c',
      documentNumber: 'GRN-1',
      status: undefined,
      fromDate: undefined,
      toDate: undefined,
      page: '1',
      pageSize: '25',
    });
  });
});
