import { contractFields } from '@/shared/contract/schema';
import {
  appliedPricing,
  canRequestOverride,
  hasAgreedRate,
  overrideForLine,
  overrideRequestBody,
  overrideState,
  proposalProblem,
  type PriceOverride,
} from './price-override';
import { quoteLineBody } from './quote-lines';

const line = {
  id: 'ql-1',
  serviceId: 'svc-1',
  description: 'Storage',
  quantity: 10,
  unitOfMeasure: 'PLT',
  currency: 'AED',
  unitSellingPrice: 12.5,
  rateSourceType: 'SellingNegotiated',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  pricingOverrideAuditId: null,
  isUnpriced: false,
};
const ovr = (p: Partial<PriceOverride> = {}): PriceOverride => ({
  id: 'ovr-1',
  customerId: 'cus-1',
  serviceId: 'svc-1',
  sourceDocumentType: 'Quotation',
  sourceDocumentId: 'qt-1',
  rateType: 'Selling',
  rateCardId: 'rc-1',
  rateLineId: 'rl-1',
  rateVersion: 2,
  originalRate: 12.5,
  proposedRate: 11,
  currency: 'AED',
  uom: 'PLT',
  overrideReason: 'Volume deal',
  status: 'Requested',
  actorUserId: 'u-1',
  createdAtUtc: '2026-12-21T08:00:00Z',
  ...p,
});

describe('price overrides on quotation lines (BE-153)', () => {
  it('only agreed-rate lines (rate card line) need an override', () => {
    expect(hasAgreedRate(line)).toBe(true);
    expect(hasAgreedRate({ ...line, rateSourceType: 'PriceList' })).toBe(true);
    expect(hasAgreedRate({ ...line, rateSourceType: 'Manual', rateCardId: null })).toBe(false);
    expect(hasAgreedRate({ ...line, rateSourceType: 'StandardServicePrice', rateCardId: null })).toBe(false);
    expect(hasAgreedRate({ ...line, rateSourceType: 'UnpricedDraft', isUnpriced: true })).toBe(false);
  });

  it('builds a contract-valid PricingOverrideRequest from the saved line', () => {
    const body = overrideRequestBody(
      { id: 'qt-1', customerId: 'cus-1', currency: 'AED', currentRevisionNumber: 2 },
      line,
      11,
      '  Volume deal ',
    );
    const names = new Set(contractFields('PricingOverrideRequest').map((f) => f.name));
    for (const k of Object.keys(body)) expect(names.has(k)).toBe(true);
    expect(body).toMatchObject({
      sourceDocumentType: 'Quotation',
      sourceDocumentId: 'qt-1',
      sourceDocumentRevision: 2,
      rateType: 'Selling',
      rateCardId: 'rc-1',
      rateLineId: 'rl-1',
      rateVersion: 2,
      originalRate: 12.5,
      proposedRate: 11,
      uom: 'PLT',
      reason: 'Volume deal',
      customerId: 'cus-1',
      serviceId: 'svc-1',
    });
  });

  it('finds the line override and its state', () => {
    const list = [
      ovr({ id: 'old', status: 'Rejected', createdAtUtc: '2026-12-20T08:00:00Z' }),
      ovr(),
      ovr({ id: 'other', serviceId: 'svc-2' }),
    ];
    expect(overrideForLine(line, list)?.id).toBe('ovr-1');
    expect(overrideState(line, list[1]).kind).toBe('requested');
    expect(overrideState(line, ovr({ status: 'Approved' })).kind).toBe('approved');
    expect(overrideState(line, ovr({ status: 'Approved', consumedByDocumentId: 'qt-1' })).kind).toBe(
      'applied',
    );
    expect(overrideState(line, undefined).kind).toBe('none');
    expect(canRequestOverride(line, { kind: 'none' })).toBe(true);
    expect(canRequestOverride(line, overrideState(line, list[1]))).toBe(false);
    expect(canRequestOverride(line, overrideState(line, list[0]))).toBe(true);
  });

  it('applies an approved price as an Override line with the same rate line', () => {
    const o = ovr({ status: 'Approved' });
    const body = quoteLineBody(
      line,
      {
        serviceId: 'svc-1',
        description: 'Storage',
        quantity: 10,
        unitOfMeasure: 'PLT',
        pricing: appliedPricing(line, o),
      },
      'AED',
      's-1',
    );
    expect(body).toMatchObject({
      unitSellingPrice: 11,
      rateSourceType: 'Override',
      rateCardId: 'rc-1',
      rateLineId: 'rl-1',
      rateVersion: 2,
      pricingOverrideAuditId: 'ovr-1',
      isUnpriced: false,
    });
  });

  it('checks the proposed price', () => {
    expect(proposalProblem('', 'x', 12.5)).toMatch(/Enter/);
    expect(proposalProblem('-1', 'x', 12.5)).toMatch(/negative/);
    expect(proposalProblem('12.5', 'x', 12.5)).toMatch(/agreed rate already/);
    expect(proposalProblem('11', ' ', 12.5)).toMatch(/reason/);
    expect(proposalProblem('11', 'Volume deal', 12.5)).toBeUndefined();
  });
});
