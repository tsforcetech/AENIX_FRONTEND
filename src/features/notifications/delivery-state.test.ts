import { describe, expect, it } from 'vitest';
import { canResendInvitation, deliveryState } from './delivery-state';

describe('deliveryState', () => {
  it('keeps Queued, Accepted by provider, Delivered and Ambiguous distinct', () => {
    const labels = ['Queued', 'AcceptedByProvider', 'Delivered', 'Ambiguous'].map(
      (s) => deliveryState(s).label,
    );
    expect(new Set(labels).size).toBe(4);
    expect(deliveryState('Queued').label).not.toBe('Delivered');
  });
  it('offers retry only for a failed delivery', () => {
    expect(deliveryState('Failed').canRetry).toBe(true);
    for (const s of ['Queued', 'Processing', 'AcceptedByProvider', 'Delivered', 'Ambiguous'])
      expect(deliveryState(s).canRetry).toBe(false);
  });
  it('marks an ambiguous outcome', () => {
    expect(deliveryState('Ambiguous').ambiguous).toBe(true);
  });
});

describe('canResendInvitation (BE-008)', () => {
  it('blocks resend while the outcome is ambiguous', () => {
    expect(canResendInvitation({ status: 'Pending', deliveryOutcome: 'Ambiguous' })).toBe(false);
  });
  it('allows resend of a pending, queued or failed invitation', () => {
    expect(canResendInvitation({ status: 'Pending', deliveryOutcome: 'Failed' })).toBe(true);
    expect(canResendInvitation({ status: 'Pending', deliveryOutcome: 'Queued' })).toBe(true);
  });
  it('never resends an accepted invitation', () => {
    expect(canResendInvitation({ status: 'Accepted', deliveryOutcome: 'Delivered' })).toBe(false);
  });
});
