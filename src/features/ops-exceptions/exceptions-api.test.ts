import { describe, expect, it } from 'vitest';
import { canAssign, domainLabel, sourceLink } from './exceptions-api';

describe('central exceptions (BE-039)', () => {
  it('links sources that have a screen, by resource id', () => {
    expect(sourceLink({ sourceResourceType: 'GoodsReceiptNote', sourceResourceId: 'g1' })).toEqual({
      to: '/ops/warehouse/grns/$id',
      params: { id: 'g1' },
    });
    expect(sourceLink({ sourceResourceType: 'Job', sourceResourceId: 'j1' })?.params).toEqual({
      jobId: 'j1',
    });
    expect(sourceLink({ sourceResourceType: 'Unknown', sourceResourceId: 'x' })).toBeUndefined();
    expect(sourceLink({ sourceResourceType: 'Job', sourceResourceId: null })).toBeUndefined();
  });
  it('assigns only open exceptions with a stamp', () => {
    expect(canAssign({ status: 'Open', concurrencyStamp: 's' })).toBe(true);
    expect(canAssign({ status: 'Resolved', concurrencyStamp: 's' })).toBe(false);
    expect(canAssign({ status: 'Open', concurrencyStamp: null })).toBe(false);
  });
  it('names domains in plain words', () => {
    expect(domainLabel('WarehouseInbound')).toBe('Warehouse receiving');
  });
});
