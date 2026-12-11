import { distinctProductLists, inboundRowKey } from './wh-api';

describe('inbound register with linked GRNs (LIVE-016)', () => {
  const rows = [
    { productListId: 'pl-1', grnId: 'grn-1' },
    { productListId: 'pl-1', grnId: 'grn-2' },
    { productListId: 'pl-2', grnId: null },
  ];
  it('keeps one row per goods receipt with unique keys', () => {
    const keys = rows.map(inboundRowKey);
    expect(new Set(keys).size).toBe(3);
  });
  it('counts and offers each product list once', () => {
    expect(distinctProductLists(rows).map((r) => r.productListId)).toEqual(['pl-1', 'pl-2']);
  });
});
