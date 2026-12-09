import { readableStatus, toneForStatus } from './Badge';

describe('status badges', () => {
  it.each([
    ['Active', 'Active'],
    ['PendingApproval', 'Pending approval'],
    ['PENDING_APPROVAL', 'Pending approval'],
    ['in_transit', 'In transit'],
    ['Partially paid', 'Partially paid'],
    ['FCL', 'FCL'],
    ['Superseded', 'Superseded'],
  ])('%s reads as %s', (raw, text) => {
    expect(readableStatus(raw)).toBe(text);
  });

  it('picks a tone for server spellings of known and unknown statuses', () => {
    expect(toneForStatus('Active')).toBe('success');
    expect(toneForStatus('ACTIVE')).toBe('success');
    expect(toneForStatus('Inactive')).toBe('neutral');
    expect(toneForStatus('PendingApproval')).toBe('warning');
    expect(toneForStatus('REJECTED')).toBe('danger');
    expect(toneForStatus('Cancelled')).toBe('neutral');
    expect(toneForStatus('Superseded')).toBe('neutral');
  });
});
