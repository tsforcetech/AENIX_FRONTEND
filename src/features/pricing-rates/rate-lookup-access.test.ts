import type { SessionPrincipal } from '@/shared/auth/session';
import { rateLookupTypes, sameType } from './rate-lookup-access';

const p = (permissions: string[]): SessionPrincipal => ({
  userId: 'u',
  displayName: 'U',
  email: 'u@example.com',
  role: 'r',
  actorType: 'staff',
  permissions,
  prototype: false,
});

describe('rate lookup branch visibility (handoff C1)', () => {
  it('buying-only user sees Buying only', () => {
    expect(rateLookupTypes(p(['pricing.buying_rate.view']))).toEqual(['Buying']);
  });

  it('selling-only users see Selling only, with any of the four selling codes', () => {
    for (const c of [
      'pricing.selling_rate.view',
      'pricing.price_list.view',
      'commercial.quotation.manage',
      'commercial.quotation.view',
    ])
      expect(rateLookupTypes(p([c]))).toEqual(['Selling']);
  });

  it('both, none and wildcard', () => {
    expect(rateLookupTypes(p(['pricing.buying_rate.view', 'pricing.price_list.view']))).toEqual([
      'Selling',
      'Buying',
    ]);
    expect(rateLookupTypes(p(['pricing.history.view']))).toEqual([]);
    expect(rateLookupTypes(undefined)).toEqual([]);
    expect(rateLookupTypes(p(['pricing.*']))).toEqual(['Selling', 'Buying']);
  });

  it('rateType compares case-insensitively', () => {
    expect(sameType('Buying', 'buying')).toBe(true);
    expect(sameType('Selling', ' SELLING ')).toBe(true);
    expect(sameType('Selling', 'Buying')).toBe(false);
    expect(sameType('Selling', undefined)).toBe(false);
  });
});
