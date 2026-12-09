import { describe, expect, it } from 'vitest';
import { contractFields, type ContractField } from '@/shared/contract/schema';
import { fieldLabel, opsValidate, withDefaults } from './fields';

describe('fieldLabel', () => {
  it('removes wire jargon from contract field names', () => {
    expect(fieldLabel('plannedDepartureUtc', 'datetime')).toBe('Planned departure');
    expect(fieldLabel('cutoffHourUtc', 'integer')).toBe('Cutoff hour (UTC)');
    expect(fieldLabel('currencyCode', 'text')).toBe('Currency');
    expect(fieldLabel('uomCode', 'text')).toBe('Unit');
    expect(fieldLabel('cargoUom', 'text')).toBe('Cargo unit');
    expect(fieldLabel('customerPoRef', 'text')).toBe('Customer PO reference');
    expect(fieldLabel('verifiedDocumentIds', 'json')).toBe('Verified documents');
    expect(fieldLabel('handlingRestrictionsJson', 'json')).toBe('Handling restrictions');
    expect(fieldLabel('eventTimestampUtc', 'datetime')).toBe('Event time');
    expect(fieldLabel('cargoWeightKg', 'number')).toBe('Cargo weight (kg)');
    expect(fieldLabel('vendorId', 'uuid')).toBe('Vendor');
  });

  it('keeps names that are already plain', () => {
    expect(fieldLabel('reason', 'text')).toBe('Reason');
    expect(fieldLabel('vatCode', 'text')).toBe('VAT code');
    expect(fieldLabel('unitOfMeasure', 'text')).toBe('Unit of measure');
  });
});

describe('withDefaults', () => {
  const f = (name: string, kind: ContractField['kind'], mustFill = true): ContractField => ({
    name,
    kind,
    nullable: !mustFill,
    mustFill,
  });

  it('prefills today and AED only for empty required fields', () => {
    const out = withDefaults(
      [
        f('expenseDateUtc', 'datetime'),
        f('jobDate', 'date'),
        f('currency', 'text'),
        f('plannedStartUtc', 'datetime'),
        f('fuelDateUtc', 'datetime', false),
      ],
      { expenseDateUtc: '', jobDate: '2026-01-02', currency: '', plannedStartUtc: '', fuelDateUtc: '' },
    );
    expect(out.expenseDateUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(out.jobDate).toBe('2026-01-02');
    expect(out.currency).toBe('AED');
    expect(out.plannedStartUtc).toBe('');
    expect(out.fuelDateUtc).toBe('');
  });
});

describe('opsValidate', () => {
  it('uses plain labels and "Choose" for pickers', () => {
    const fields = contractFields('CreateFleetTripRequest')
      .filter((x) => ['plannedDepartureUtc', 'routeId'].includes(x.name))
      .map((x) => ({ ...x, mustFill: true }));
    const errs = opsValidate(fields, { plannedDepartureUtc: '', routeId: '' }, { picks: ['routeId'] });
    expect(errs.plannedDepartureUtc).toBe('Enter planned departure');
    expect(errs.routeId).toBe('Choose a route');
  });
});
