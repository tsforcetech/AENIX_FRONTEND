import { describe, expect, it } from 'vitest';
import { ISSUED_HANDOVER_FROM, RECEIVED_PRESENT_FROM, canStep, proFormaDateProblem } from './gap-b-api';

describe('GAP-B finance rules', () => {
  it('flags a pro-forma valid-until date before its issue date only', () => {
    expect(proFormaDateProblem('2026-12-25', '2026-12-24')).toBe('Valid until is before the issue date.');
    expect(proFormaDateProblem('2026-12-25', '2026-12-25')).toBeFalsy();
    expect(proFormaDateProblem('2026-12-25', '')).toBeFalsy();
  });

  it('offers cheque steps only from the statuses the server accepts', () => {
    expect(canStep(RECEIVED_PRESENT_FROM, 'Held')).toBe(true);
    expect(canStep(RECEIVED_PRESENT_FROM, 'Presented')).toBe(false);
    expect(canStep(ISSUED_HANDOVER_FROM, 'Cleared')).toBe(false);
    expect(canStep(ISSUED_HANDOVER_FROM, undefined)).toBe(false);
  });
});
