import { describe, expect, it } from 'vitest';
import {
  billingAddress,
  customerTermsDays,
  primaryContact,
  readLastBranch,
  rememberBranch,
  validityPresets,
} from './entry-defaults';
import type { Address, Contact, CustomerDetail } from './PricedLines';

const addr = (id: string, addressType: string, isDefault = false): Address => ({
  id,
  addressType,
  addressLine1: 'x',
  city: 'Dubai',
  countryCode: 'AE',
  isDefault,
});

describe('entry defaults (UX-008-B)', () => {
  it('takes payment terms from the customer, else its credit days', () => {
    const c = { id: 'c', code: 'A', name: 'A' } as CustomerDetail;
    expect(customerTermsDays({ ...c, paymentTermsDays: 45, creditDays: 30 })).toBe('45');
    expect(customerTermsDays({ ...c, paymentTermsDays: null, creditDays: 30 })).toBe('30');
    expect(customerTermsDays(c)).toBeUndefined();
  });

  it('prefers the default billing address, then any billing, then the default, then the first', () => {
    expect(
      billingAddress([addr('a', 'Shipping', true), addr('b', 'Billing'), addr('c', 'Billing', true)])?.id,
    ).toBe('c');
    expect(billingAddress([addr('a', 'Shipping', true), addr('b', 'Billing')])?.id).toBe('b');
    expect(billingAddress([addr('a', 'Shipping'), addr('b', 'Site', true)])?.id).toBe('b');
    expect(billingAddress([addr('a', 'Shipping')])?.id).toBe('a');
    expect(billingAddress([])).toBeUndefined();
  });

  it('picks the primary contact, else the first', () => {
    const k = (id: string, isPrimary: boolean) => ({ id, fullName: id, isPrimary }) as Contact;
    expect(primaryContact([k('a', false), k('b', true)])?.id).toBe('b');
    expect(primaryContact([k('a', false)])?.id).toBe('a');
  });

  it('offers 7, 15 and 30-day validity from the start date, none without one', () => {
    expect(validityPresets('2026-12-31').map((p) => [p.label, p.value])).toEqual([
      ['7 days', '2027-01-07'],
      ['15 days', '2027-01-15'],
      ['30 days', '2027-01-30'],
    ]);
    expect(validityPresets('')).toEqual([]);
  });

  it('remembers the last branch per user (id only)', () => {
    rememberBranch('u1', 'br-2');
    expect(readLastBranch('u1')).toBe('br-2');
    expect(readLastBranch('u2')).toBe('');
    rememberBranch('u1', '');
    expect(readLastBranch('u1')).toBe('');
  });
});
