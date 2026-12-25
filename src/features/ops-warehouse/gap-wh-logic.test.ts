import { describe, expect, it } from 'vitest';
import {
  jsonListCount,
  outputPath,
  reconstructBody,
  reconstructProblems,
  snapshotEntries,
  vendorViewPath,
} from './gap-wh-logic';

const form = {
  warehouseId: 'wh-1',
  customerId: '',
  fromDate: '2026-12-01',
  toDate: '2026-12-10',
  measurementDimension: '',
  persistSnapshots: false,
};

describe('GAP-C warehouse outputs and occupancy', () => {
  it('builds output and vendor-view paths from the contract', () => {
    expect(outputPath('customer-grn', 'a b')).toBe('/api/v1/operations/warehouse/customer-outputs/a%20b');
    expect(outputPath('delivery', 'x')).toBe('/api/v1/operations/warehouse/delivery-outputs/x');
    expect(vendorViewPath('r1')).toBe('/api/v1/operations/warehouse/release-orders/r1/vendor-view');
    expect(vendorViewPath('r1', 'v1')).toBe(
      '/api/v1/operations/warehouse/release-orders/r1/vendor-view?vendorId=v1',
    );
  });

  it('reads id lists and snapshots without recalculating anything', () => {
    expect(jsonListCount('["a","b"]')).toBe(2);
    expect(jsonListCount('')).toBe(0);
    expect(jsonListCount('{bad')).toBeNull();
    expect(snapshotEntries('{"grnNumber":"GRN-1","lines":[1,2],"note":null}')).toEqual([
      { label: 'Grn Number', value: 'GRN-1' },
      { label: 'Lines', value: '2 items' },
      { label: 'Note', value: '—' },
    ]);
    expect(snapshotEntries('nope')).toBeNull();
    expect(snapshotEntries(undefined)).toEqual([]);
  });

  it('defaults reconstruction to a preview and validates the period', () => {
    expect(reconstructProblems(form)).toEqual([]);
    expect(reconstructProblems({ ...form, toDate: '2026-11-01' })).toEqual([
      'The period ends before it starts.',
    ]);
    expect(reconstructProblems({ ...form, warehouseId: '' })).toContain('Choose a warehouse.');
    expect(reconstructBody(form)).toEqual({
      warehouseId: 'wh-1',
      customerId: null,
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      measurementDimension: 'ActualPalletPosition',
      measurementRuleVersionId: null,
      persistSnapshots: false,
      customerProjectId: null,
      vendorId: null,
    });
  });
});
