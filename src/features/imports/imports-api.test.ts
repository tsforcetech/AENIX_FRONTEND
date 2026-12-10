import {
  autoMatch,
  canConfirmType,
  choiceProblems,
  fileHint,
  fromRulesJson,
  profileCode,
  rawValues,
  rowIssues,
  safeFileName,
  toColumnMappings,
  toRules,
} from './imports-api';

const targets = ['SKU', 'Description', 'Quantity', 'UOM', 'BatchLot', 'ExpiryDate'];

describe('imports column matching', () => {
  it('auto-matches exact names and the server aliases, each target once', () => {
    expect(autoMatch(['Item Code', 'Qty', 'Unit', 'Lot', 'Colour', 'sku'], targets)).toEqual({
      'Item Code': 'SKU',
      Qty: 'Quantity',
      Unit: 'UOM',
      Lot: 'BatchLot',
      Colour: '',
      sku: '',
    });
  });

  it('builds the TargetField → header map and profile rules', () => {
    const choice = { 'Item Code': 'SKU', Qty: 'Quantity', Notes: '' };
    expect(toColumnMappings(choice)).toEqual({ SKU: 'Item Code', Quantity: 'Qty' });
    expect(toRules(choice, ['SKU'], { Qty: 'ParseDecimal' })).toEqual([
      { targetField: 'SKU', sourceHeader: 'Item Code', transformation: null, required: true },
      { targetField: 'Quantity', sourceHeader: 'Qty', transformation: 'ParseDecimal', required: false },
    ]);
  });

  it('reads stored rules in PascalCase, camelCase and the legacy object form', () => {
    expect(
      fromRulesJson(
        '[{"TargetField":"SKU","SourceHeader":"Item","Transformation":"Trim"},{"targetField":"UOM","sourceHeader":"Unit"}]',
      ),
    ).toEqual({ choice: { Item: 'SKU', Unit: 'UOM' }, transforms: { Item: 'Trim' } });
    expect(fromRulesJson('{"Quantity":"Qty"}').choice).toEqual({ Qty: 'Quantity' });
    expect(fromRulesJson('not json')).toEqual({ choice: {}, transforms: {} });
    expect(fromRulesJson(null).choice).toEqual({});
  });

  it('reports missing required and doubly used fields', () => {
    expect(choiceProblems({ A: 'SKU', B: 'SKU', C: '' }, ['SKU', 'Quantity', 'UOM'])).toEqual({
      missing: ['Quantity', 'UOM'],
      duplicates: ['SKU'],
    });
  });
});

describe('imports row parsing', () => {
  it('reads structured issues with field and suggestion, falling back to plain messages', () => {
    expect(
      rowIssues(
        '[{"Code":"InvalidUom","Severity":"Error","Message":"Unit BOX unknown","Field":"UOM","SuggestedResolution":"Use CTN"}]',
      ),
    ).toEqual([
      {
        code: 'InvalidUom',
        severity: 'Error',
        message: 'Unit BOX unknown',
        field: 'UOM',
        suggestion: 'Use CTN',
      },
    ]);
    expect(rowIssues(null, '["Quantity must be positive"]')).toEqual([
      { code: '', severity: 'Error', message: 'Quantity must be positive', field: null, suggestion: null },
    ]);
    expect(rowIssues(null, null)).toEqual([]);
  });

  it('reads original cell values with or without the Values/Meta envelope', () => {
    expect(rawValues('{"Values":{"SKU":"A1","Qty":"3"},"Meta":{}}')).toEqual({ SKU: 'A1', Qty: '3' });
    expect(rawValues('{"SKU":"A1"}')).toEqual({ SKU: 'A1' });
    expect(rawValues('x')).toEqual({});
  });
});

describe('imports safety helpers', () => {
  it('only confirms reviewed operational document types (FIN-001)', () => {
    expect(['ProductList', 'GRN', 'OutboundRequest', 'POD'].every(canConfirmType)).toBe(true);
    expect(canConfirmType('CustomerPriceList')).toBe(false);
    expect(canConfirmType('FleetExpense')).toBe(false);
  });

  it('sanitises download names', () => {
    expect(safeFileName('../../etc/passwd', 'x')).toBe('passwd');
    expect(safeFileName('C:\\temp\\a<b>.csv', 'x')).toBe('a_b_.csv');
    expect(safeFileName('...', 'fallback.csv')).toBe('fallback.csv');
    expect(safeFileName(undefined, 'fallback.csv')).toBe('fallback.csv');
  });

  it('makes a profile code from the name (never a document number)', () => {
    expect(profileCode('Acme GRN layout', 'ab12')).toBe('ACME-GRN-LAYOUT-AB12');
    expect(profileCode('***', 'ab12')).toBe('MAP-AB12');
  });

  it('describes the file limits in plain words', () => {
    expect(fileHint(5 * 1024 * 1024, 5000)).toContain('up to 5 MB and 5,000 rows');
  });
});
