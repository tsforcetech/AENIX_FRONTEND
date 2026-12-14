import { formKeyAction, gridKeyAction, type GridKeyContext } from './grid-keys';

const ctx = (o: Partial<GridKeyContext> = {}): GridKeyContext => ({
  lastCell: false,
  lastRow: false,
  canAdd: true,
  canInsert: true,
  canMove: false,
  canRemoveEmpty: false,
  ...o,
});

describe('gridKeyAction', () => {
  it('Enter moves to the next cell, and adds a line on the last cell of the last line', () => {
    expect(gridKeyAction({ key: 'Enter' }, ctx())).toEqual({ type: 'next' });
    expect(gridKeyAction({ key: 'Enter' }, ctx({ lastCell: true }))).toEqual({ type: 'next' });
    expect(gridKeyAction({ key: 'Enter' }, ctx({ lastCell: true, lastRow: true }))).toEqual({ type: 'add' });
    expect(gridKeyAction({ key: 'Enter' }, ctx({ lastCell: true, lastRow: true, canAdd: false }))).toBeNull();
  });
  it('leaves Enter to an open list and to text areas', () => {
    expect(gridKeyAction({ key: 'Enter' }, ctx({ popupOpen: true }))).toBeNull();
    expect(gridKeyAction({ key: 'Enter' }, ctx({ ownsEnter: true }))).toBeNull();
  });
  it('Shift+Enter and Alt+↓ add a line below; Alt+↑/↓ move it where order matters', () => {
    expect(gridKeyAction({ key: 'Enter', shiftKey: true }, ctx())).toEqual({ type: 'insert' });
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true }, ctx())).toEqual({ type: 'insert' });
    expect(gridKeyAction({ key: 'ArrowUp', altKey: true }, ctx())).toBeNull();
    expect(gridKeyAction({ key: 'ArrowUp', altKey: true }, ctx({ canMove: true }))).toEqual({
      type: 'move',
      by: -1,
    });
    expect(gridKeyAction({ key: 'ArrowDown', altKey: true }, ctx({ canMove: true }))).toEqual({
      type: 'move',
      by: 1,
    });
  });
  it('Ctrl/⌘+Backspace removes only an empty line', () => {
    expect(gridKeyAction({ key: 'Backspace', ctrlKey: true }, ctx())).toBeNull();
    expect(gridKeyAction({ key: 'Backspace', ctrlKey: true }, ctx({ canRemoveEmpty: true }))).toEqual({
      type: 'remove',
    });
    expect(gridKeyAction({ key: 'Backspace', metaKey: true }, ctx({ canRemoveEmpty: true }))).toEqual({
      type: 'remove',
    });
    expect(gridKeyAction({ key: 'Backspace' }, ctx({ canRemoveEmpty: true }))).toBeNull();
  });
});

describe('formKeyAction', () => {
  const all = { hasDraft: true, hasPrimary: true, hasCancel: true, blocked: false };
  it('maps Ctrl/⌘+S, Ctrl/⌘+Enter and Esc', () => {
    expect(formKeyAction({ key: 's', ctrlKey: true }, all)).toBe('draft');
    expect(formKeyAction({ key: 'S', metaKey: true }, all)).toBe('draft');
    expect(formKeyAction({ key: 'Enter', ctrlKey: true }, all)).toBe('primary');
    expect(formKeyAction({ key: 'Escape' }, all)).toBe('cancel');
    expect(formKeyAction({ key: 's' }, all)).toBeNull();
  });
  it('Ctrl/⌘+S needs a draft action; Ctrl/⌘+Enter falls back to the only save', () => {
    const one = { ...all, hasPrimary: false };
    expect(formKeyAction({ key: 'Enter', ctrlKey: true }, one)).toBe('draft');
    expect(formKeyAction({ key: 's', ctrlKey: true }, { ...all, hasDraft: false })).toBeNull();
  });
  it('does nothing while a list, menu or another dialog is open', () => {
    expect(formKeyAction({ key: 's', ctrlKey: true }, { ...all, blocked: true })).toBeNull();
    expect(formKeyAction({ key: 'Escape' }, { ...all, blocked: true })).toBeNull();
  });
});
