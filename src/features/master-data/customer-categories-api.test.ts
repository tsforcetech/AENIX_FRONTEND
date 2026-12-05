import { toCreateRequest } from './customer-categories-api';

describe('CreatePartyCategoryRequest mapping', () => {
  it('trims, sends nulls for empty optional fields and never invents a price list', () => {
    expect(
      toCreateRequest({
        code: ' ret ',
        name: ' Retail ',
        serviceClassification: '',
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
