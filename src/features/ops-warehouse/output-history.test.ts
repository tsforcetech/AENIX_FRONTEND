import { describe, expect, it } from 'vitest';
import { outputReadPath, outputsListPath } from './gap-wh-logic';

describe('C4 stored output history', () => {
  it('lists outputs beside the GRN and POD', () => {
    expect(outputsListPath('customer-grn', 'g 1')).toBe(
      '/api/v1/operations/warehouse/grns/g%201/customer-outputs',
    );
    expect(outputsListPath('delivery', 'p1')).toBe('/api/v1/operations/warehouse/pods/p1/customer-outputs');
  });

  it('reopens through the returned retrieval path only when it is the read-back route for that id', () => {
    const ok = '/api/v1/operations/warehouse/customer-outputs/AB-12';
    expect(outputReadPath('customer-grn', 'ab-12', ok)).toBe(ok);
    expect(outputReadPath('delivery', 'x1', '/api/v1/operations/warehouse/delivery-outputs/x1')).toBe(
      '/api/v1/operations/warehouse/delivery-outputs/x1',
    );
    // Wrong kind, other id, other host, extra segments → the known route by id.
    const known = '/api/v1/operations/warehouse/customer-outputs/ab-12';
    expect(
      outputReadPath('customer-grn', 'ab-12', '/api/v1/operations/warehouse/delivery-outputs/ab-12'),
    ).toBe(known);
    expect(outputReadPath('customer-grn', 'ab-12', '/api/v1/operations/warehouse/customer-outputs/zz')).toBe(
      known,
    );
    expect(outputReadPath('customer-grn', 'ab-12', 'https://evil.example/x')).toBe(known);
    expect(
      outputReadPath('customer-grn', 'ab-12', '/api/v1/operations/warehouse/customer-outputs/ab-12/../x'),
    ).toBe(known);
    expect(outputReadPath('customer-grn', 'ab-12', undefined)).toBe(known);
  });
});
