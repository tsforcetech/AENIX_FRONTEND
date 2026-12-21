import type { Tone } from '@/shared/ui/Badge';

/**
 * One reading of an external delivery outcome (WORKER-OPS-001: BE-008 invitations, BE-071 document
 * deliveries, BE-087 notification deliveries). Queued is not delivered, "accepted by the provider" is
 * not "delivered", and an ambiguous outcome must be checked with the provider before anything is sent
 * again (a blind retry could send twice). Only a failed delivery may be retried; the server still
 * decides (409 for a delivered, accepted, processing or leased delivery).
 */
export interface DeliveryState {
  label: string;
  tone: Tone;
  /** Short explanation for the user. */
  note: string;
  /** A retry / resend may be offered. */
  canRetry: boolean;
  /** The outcome is unknown and needs reconciling first. */
  ambiguous: boolean;
}

const STATES: Record<string, Omit<DeliveryState, 'ambiguous'>> = {
  Queued: {
    label: 'Queued',
    tone: 'info',
    note: 'Waiting to be sent by the background service.',
    canRetry: false,
  },
  Pending: {
    label: 'Queued',
    tone: 'info',
    note: 'Waiting to be sent by the background service.',
    canRetry: false,
  },
  Processing: { label: 'Sending', tone: 'info', note: 'Being sent now.', canRetry: false },
  Dispatching: { label: 'Sending', tone: 'info', note: 'Being sent now.', canRetry: false },
  AcceptedByProvider: {
    label: 'Accepted by provider',
    tone: 'brand',
    note: 'The email provider accepted it; arrival is not yet confirmed.',
    canRetry: false,
  },
  Delivered: { label: 'Delivered', tone: 'success', note: 'Delivered.', canRetry: false },
  Ambiguous: {
    label: 'Outcome unknown',
    tone: 'warning',
    note: 'The provider did not confirm the outcome. Check with the provider before sending again.',
    canRetry: false,
  },
  Failed: { label: 'Failed', tone: 'danger', note: 'Not sent. You can try again.', canRetry: true },
  Cancelled: { label: 'Cancelled', tone: 'neutral', note: 'Cancelled.', canRetry: false },
  NotConfigured: {
    label: 'Not sent (email off)',
    tone: 'neutral',
    note: 'Email is not set up.',
    canRetry: false,
  },
  DeliveryDisabled: {
    label: 'Not sent (email off)',
    tone: 'neutral',
    note: 'Email is not set up.',
    canRetry: false,
  },
};

export function deliveryState(status: string | null | undefined): DeliveryState {
  const s = String(status ?? '').trim();
  const known = STATES[s];
  if (known) return { ...known, ambiguous: s === 'Ambiguous' };
  return {
    label: s ? s.replace(/([a-z])([A-Z])/g, '$1 $2') : 'Unknown',
    tone: 'neutral',
    note: '',
    canRetry: false,
    ambiguous: false,
  };
}

/** Invitations (BE-008): resend only a pending invitation whose delivery outcome is not ambiguous. */
export function canResendInvitation(inv: { status: string; deliveryOutcome: string | null | undefined }) {
  const s = deliveryState(inv.deliveryOutcome);
  return inv.status === 'Pending' && !s.ambiguous && inv.deliveryOutcome !== 'Processing';
}
