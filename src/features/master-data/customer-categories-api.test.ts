import {
  customerCategoriesPath,
  formFromRow,
  toCreateRequest,
  toUpdateRequest,
  type PartyCategoryMaster,
} from './customer-categories-api';

const row: PartyCategoryMaster = {
  id: 'c-1',
  companyId: 'co-1',
  code: 'RET',
  name: 'Retail',
  defaultPriceListId: 'pl-9',
  serviceClassification: 'legacy',
  defaultPaymentTermsId: null,
  postingProfileCode: 'PP',
  documentPolicyCode: null,
  isActive: true,
  concurrencyStamp: 'stamp-1',
};

describe('CreatePartyCategoryRequest mapping', () => {
  it('trims, sends nulls for empty optional fields and never invents a price list', () => {
    expect(
      toCreateRequest({
        code: ' ret ',
        name: ' Retail ',
        defaultPaymentTermsId: 'pt-1',
        postingProfileCode: '  ',
        documentPolicyCode: 'DOC',
      }),
    ).toEqual({
      code: 'ret',
      name: 'Retail',
      defaultPriceListId: null,
      serviceClassification: null,
      defaultPaymentTermsId: 'pt-1',
      postingProfileCode: null,
      documentPolicyCode: 'DOC',
    });
  });
});

describe('UpdatePartyCategoryRequest mapping', () => {
  it('sends the concurrency stamp and preserves fields the screen does not edit', () => {
    const form = { ...formFromRow(row), name: ' Retail B ', postingProfileCode: '' };
    expect(toUpdateRequest(row, form)).toEqual({
      name: 'Retail B',
      defaultPriceListId: 'pl-9',
      serviceClassification: 'legacy',
      defaultPaymentTermsId: null,
      postingProfileCode: null,
      documentPolicyCode: null,
      concurrencyStamp: 'stamp-1',
    });
  });
});

describe('status filter', () => {
  it('uses the server isActive query parameter', () => {
    expect(customerCategoriesPath('active')).toBe('/api/v1/master/customer-categories?isActive=true');
    expect(customerCategoriesPath('inactive')).toBe('/api/v1/master/customer-categories?isActive=false');
    expect(customerCategoriesPath('all')).toBe('/api/v1/master/customer-categories');
  });
});
