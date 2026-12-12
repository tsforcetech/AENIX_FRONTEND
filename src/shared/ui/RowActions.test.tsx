import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RowActions, actionsColumn, sortRowActions, type RowAction } from './RowActions';
import { validateEditSearch } from './edit-link';

describe('RowActions', () => {
  it('names every icon button with the action and the record, in the standard order', () => {
    render(
      <RowActions
        record="DEMO-CUS-001"
        actions={[
          { kind: 'deactivate', onClick: () => undefined },
          { kind: 'edit', onClick: () => undefined },
          false,
          { kind: 'open', onClick: () => undefined },
        ]}
      />,
    );
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Open DEMO-CUS-001', 'Edit DEMO-CUS-001', 'Deactivate DEMO-CUS-001']);
    expect(screen.getByRole('button', { name: 'Edit DEMO-CUS-001' })).toHaveAttribute(
      'title',
      'Edit DEMO-CUS-001',
    );
  });

  it('keeps clicks away from the row', async () => {
    const onRow = vi.fn();
    const onEdit = vi.fn();
    render(
      <div role="presentation" onClick={onRow}>
        <RowActions record="X-1" actions={[{ kind: 'edit', onClick: onEdit }]} />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Edit X-1' }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onRow).not.toHaveBeenCalled();
  });

  it('moves the rest into a "More" menu when a row has more than four actions', async () => {
    const onDelete = vi.fn();
    render(
      <RowActions
        record="X-1"
        actions={[
          { kind: 'delete', onClick: onDelete },
          { kind: 'open', onClick: () => undefined },
          { kind: 'edit', onClick: () => undefined },
          { kind: 'copy', onClick: () => undefined },
          { kind: 'deactivate', onClick: () => undefined },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Open X-1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy X-1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete X-1' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'More actions for X-1' }));
    const menu = screen.getByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((m) => m.textContent),
    ).toEqual(['Deactivate', 'Delete']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('sorts destructive actions last and keeps the given order otherwise', () => {
    const a: RowAction[] = [
      { kind: 'remove' },
      { kind: 'other', verb: 'Suspend' },
      { kind: 'print' },
      { kind: 'activate' },
    ];
    expect(sortRowActions(a).map((x) => x.verb ?? x.kind)).toEqual([
      'print',
      'Suspend',
      'activate',
      'remove',
    ]);
  });

  it('shows a busy spinner and ignores clicks while busy', async () => {
    const onClick = vi.fn();
    render(<RowActions record="X-1" actions={[{ kind: 'activate', busy: true, onClick }]} />);
    const b = screen.getByRole('button', { name: 'Activate X-1' });
    expect(b).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders a ready-made control (Print) in its place and never moves it into the menu', () => {
    render(
      <RowActions
        record="X-1"
        actions={[
          { kind: 'delete', onClick: () => undefined },
          { kind: 'print', node: <button type="button">Print X-1</button> },
          { kind: 'open', onClick: () => undefined },
          { kind: 'edit', onClick: () => undefined },
          { kind: 'deactivate', onClick: () => undefined },
        ]}
      />,
    );
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(names).toEqual(['Open X-1', 'Edit X-1', 'Print X-1', 'More actions for X-1']);
  });
});

describe('actionsColumn', () => {
  it('is the trailing Actions column and renders nothing for a row without actions', () => {
    const col = actionsColumn<{ n: string; ok: boolean }>(
      (r) => r.n,
      (r) => [r.ok && { kind: 'edit', onClick: () => undefined }],
    );
    expect(col.key).toBe('actions');
    expect(col.cell({ n: 'A', ok: false })).toBeNull();
    render(<>{col.cell({ n: 'B', ok: true })}</>);
    expect(screen.getByRole('button', { name: 'Edit B' })).toBeInTheDocument();
  });
});

describe('validateEditSearch', () => {
  it('accepts only an explicit edit flag', () => {
    expect(validateEditSearch({ edit: true })).toEqual({ edit: true });
    expect(validateEditSearch({ edit: 1 })).toEqual({ edit: true });
    expect(validateEditSearch({ edit: 'true' })).toEqual({ edit: true });
    expect(validateEditSearch({ edit: 'no' })).toEqual({});
    expect(validateEditSearch({})).toEqual({});
  });
});
