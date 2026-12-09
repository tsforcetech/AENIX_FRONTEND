import {
  CONTRACT_VERSION,
  contractFields,
  humanize,
  initialValues,
  toRequestBody,
  validate,
  type FormValues,
} from './schema';

describe('contract-driven fields', () => {
  it('reads the pinned contract', () => {
    expect(CONTRACT_VERSION).toBe('1.0.0-p12-002');
  });

  it('derives kinds and must-fill from the schema', () => {
    const f = Object.fromEntries(contractFields('CreateVatRateRequest').map((x) => [x.name, x]));
    expect(f.code).toMatchObject({ kind: 'text', mustFill: true });
    expect(f.percentage).toMatchObject({ kind: 'number', mustFill: true });
    expect(f.vatTypeId).toMatchObject({ kind: 'uuid', mustFill: true });
    expect(f.effectiveFrom).toMatchObject({ kind: 'date', mustFill: true });
    expect(f.effectiveTo).toMatchObject({ kind: 'date', nullable: true, mustFill: false });
  });

  it('throws for an unknown schema instead of guessing', () => {
    expect(() => contractFields('NoSuchRequest')).toThrow();
  });

  it('maps empty optional values to null and keeps decimal strings', () => {
    const fields = contractFields('CreateVatRateRequest');
    const v: FormValues = {
      ...initialValues(fields),
      code: ' S ',
      name: 'Std',
      jurisdiction: 'AE',
      percentage: '5.00',
      vatTypeId: 'vt-1',
      effectiveFrom: '2027-01-01',
    };
    expect(validate(fields, v)).toEqual({});
    expect(toRequestBody(fields, v)).toEqual({
      code: 'S',
      name: 'Std',
      jurisdiction: 'AE',
      percentage: '5.00',
      vatTypeId: 'vt-1',
      effectiveFrom: '2027-01-01',
      effectiveTo: null,
    });
  });

  it('flags missing required values and bad numbers', () => {
    const fields = contractFields('CreateVatRateRequest');
    const errs = validate(fields, { ...initialValues(fields), percentage: 'abc' });
    expect(errs.code).toBeDefined();
    expect(errs.percentage).toBe('Enter a number');
    expect(errs.effectiveTo).toBeUndefined();
  });

  it('humanizes field names', () => {
    expect(humanize('defaultPaymentTermsId')).toBe('Default payment terms');
    expect(humanize('trn')).toBe('TRN');
    expect(humanize('vatTypeId')).toBe('VAT type');
  });
});

describe('contract defaults', () => {
  it('prefills string defaults on create but not on edit', () => {
    const fields = contractFields('CreateServiceDocumentMappingRequest');
    expect(initialValues(fields).multiplicity).toBe('Single');
    expect(initialValues(fields, { multiplicity: null }).multiplicity).toBe('');
  });
});

describe('humanize (plain-language labels)', () => {
  it.each([
    ['defaultPaymentTermsId', 'Default payment terms'],
    ['isActive', 'Active'],
    ['plannedDepartureUtc', 'Planned departure'],
    ['createdAtUtc', 'Created at'],
    ['filtersJson', 'Filters'],
    ['trnMasked', 'TRN'],
    ['roleIds', 'Roles'],
    ['categoryIds', 'Categories'],
    ['surchargePct', 'Surcharge %'],
    ['addressLine1', 'Address line 1'],
    ['weightKg', 'Weight kg'],
    ['glAccountCode', 'GL account code'],
    ['PENDING_APPROVAL', 'Pending approval'],
    ['pending_approval', 'Pending approval'],
    ['SumOfComponents', 'Sum of components'],
    ['FCL', 'FCL'],
    ['issueDate', 'Issue date'],
    ['unLocode', 'UN LOCODE'],
  ])('%s → %s', (input, out) => {
    expect(humanize(input)).toBe(out);
  });
});
