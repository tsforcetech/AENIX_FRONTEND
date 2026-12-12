import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DecisionButton, decisionMeta } from './DecisionButton';

describe('DecisionButton', () => {
  it('shows the word with its icon and names the button after the record', () => {
    render(<DecisionButton kind="approve" record="PO-0001" onClick={() => undefined} />);
    const b = screen.getByRole('button', { name: 'Approve PO-0001' });
    expect(b).toHaveTextContent('Approve');
    expect(b).toHaveAttribute('title', 'Approve PO-0001');
    expect(b.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(b.className).toContain('bg-success-subtle');
    expect(b.className).toContain('h-8');
  });

  it('uses one fixed icon and tone per decision', () => {
    expect(decisionMeta('approve').tone).toBe('success');
    expect(decisionMeta('reject').tone).toBe('danger');
    expect(decisionMeta('cancel').tone).toBe('danger');
    expect(decisionMeta('start').tone).toBe('success');
    expect(decisionMeta('complete').tone).toBe('success');
    expect(decisionMeta('retry').tone).toBe('neutral');
    render(<DecisionButton kind="reject" verb="Reject request" />);
    const b = screen.getByRole('button', { name: 'Reject request' });
    expect(b.className).toContain('bg-danger-subtle');
    expect(b).toHaveAttribute('data-decision', 'reject');
  });

  it('keeps clicks away from the row and blocks repeat clicks while busy', async () => {
    const onRow = vi.fn();
    const onClick = vi.fn();
    const { rerender } = render(
      <div role="presentation" onClick={onRow}>
        <DecisionButton kind="start" record="MNT-1" onClick={onClick} />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Start MNT-1' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onRow).not.toHaveBeenCalled();
    rerender(
      <div role="presentation" onClick={onRow}>
        <DecisionButton kind="start" record="MNT-1" onClick={onClick} busy />
      </div>,
    );
    expect(screen.getByRole('button', { name: 'Start MNT-1' })).toBeDisabled();
  });

  it('keeps an explicit accessible name', () => {
    render(<DecisionButton kind="retry" label="Retry failed nightly-sync" />);
    expect(screen.getByRole('button', { name: 'Retry failed nightly-sync' })).toHaveTextContent('Retry');
  });
});
