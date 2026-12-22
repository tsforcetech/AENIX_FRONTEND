import { describe, expect, it } from 'vitest';
import { prerequisiteLabel } from './readiness';

describe('prerequisiteLabel (BE-017)', () => {
  it('names the known service prerequisites in plain words', () => {
    expect(prerequisiteLabel('VatRateId')).toBe('VAT rate');
    expect(prerequisiteLabel('DefaultBillingProfileId')).toBe('Billing profile');
  });
  it('never shows a raw field name for an unknown one', () => {
    expect(prerequisiteLabel('UnitOfMeasureId')).not.toMatch(/Id$/);
  });
});
