import { describe, expect, it } from 'vitest';
import { EMPTY_GUID, dropEmptyIds, stageNeedsCustomer } from './commercial-api';

describe('prospect enquiries', () => {
  it('reads the all-zero customer id as none on a record, a list and a page', () => {
    expect(dropEmptyIds({ id: 'e1', customerId: EMPTY_GUID, subject: 'x' })).toEqual({
      id: 'e1',
      customerId: null,
      subject: 'x',
    });
    expect(dropEmptyIds([{ customerId: EMPTY_GUID }, { customerId: 'c1' }])).toEqual([
      { customerId: null },
      { customerId: 'c1' },
    ]);
    expect(dropEmptyIds({ items: [{ customerId: EMPTY_GUID }], total: 1 })).toEqual({
      items: [{ customerId: null }],
      total: 1,
    });
  });

  it('leaves real ids, non-id fields and the same object when nothing changes', () => {
    const r = { id: 'e1', customerId: 'c1', note: EMPTY_GUID };
    expect(dropEmptyIds(r)).toBe(r);
  });

  it('knows when a stage needs a customer', () => {
    expect(stageNeedsCustomer('["CustomerId","ContactEmail"]')).toBe(true);
    expect(stageNeedsCustomer('["NextFollowUpDate"]')).toBe(false);
    expect(stageNeedsCustomer(null)).toBe(false);
    expect(stageNeedsCustomer('not json')).toBe(false);
  });
});
