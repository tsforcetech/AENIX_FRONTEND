/**
 * UX-008-A keyboard rules, as pure functions so they can be tested without a browser.
 *
 * Editing grid (ItemTable):
 *   Enter             next cell; on the last cell of the last line, a new line (focus its first cell)
 *   Shift+Enter       new line below the current one
 *   Alt+↓             new line below (grids without ordering)
 *   Alt+↑ / Alt+↓     move the line up / down (grids whose order means something: drag handle shown)
 *   Ctrl/⌘+Backspace  remove the current line when it is empty
 * Form (FormFooter):
 *   Ctrl/⌘+S          save as draft      Ctrl/⌘+Enter  save and submit (or the primary action)
 *   Esc               cancel (asks "Discard changes?" when something changed)
 */
export interface KeyLike {
  key: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export type GridAction =
  { type: 'next' } | { type: 'add' } | { type: 'insert' } | { type: 'move'; by: -1 | 1 } | { type: 'remove' };

export interface GridKeyContext {
  /** The focused control is the last editable cell of its line. */
  lastCell: boolean;
  lastRow: boolean;
  canAdd: boolean;
  canInsert: boolean;
  canMove: boolean;
  /** The line is empty and may be removed. */
  canRemoveEmpty: boolean;
  /** A list popup (combobox) is open on the focused control: it owns the keys. */
  popupOpen?: boolean;
  /** The control takes Enter itself (text area, button). */
  ownsEnter?: boolean;
}

export function gridKeyAction(e: KeyLike, c: GridKeyContext): GridAction | null {
  if (c.popupOpen) return null;
  const mod = !!(e.ctrlKey || e.metaKey);
  if (e.key === 'Enter' && !mod && !e.altKey) {
    if (c.ownsEnter) return null;
    if (e.shiftKey) return c.canInsert || (c.lastRow && c.canAdd) ? { type: 'insert' } : null;
    if (c.lastCell && c.lastRow) return c.canAdd ? { type: 'add' } : null;
    return { type: 'next' };
  }
  if (e.altKey && !mod && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    if (c.canMove) return { type: 'move', by: e.key === 'ArrowUp' ? -1 : 1 };
    if (e.key === 'ArrowDown' && (c.canInsert || (c.lastRow && c.canAdd))) return { type: 'insert' };
    return null;
  }
  if (mod && !e.altKey && e.key === 'Backspace' && c.canRemoveEmpty) return { type: 'remove' };
  return null;
}

export type FormAction = 'draft' | 'primary' | 'cancel';

export interface FormKeyContext {
  hasDraft: boolean;
  hasPrimary: boolean;
  hasCancel: boolean;
  /** A select/combobox list, a menu or another dialog is open over the form. */
  blocked: boolean;
}

export function formKeyAction(e: KeyLike, c: FormKeyContext): FormAction | null {
  if (c.blocked) return null;
  const mod = !!(e.ctrlKey || e.metaKey);
  if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') return c.hasDraft ? 'draft' : null;
  if (mod && !e.altKey && e.key === 'Enter') return c.hasPrimary ? 'primary' : c.hasDraft ? 'draft' : null;
  if (e.key === 'Escape' && !mod && !e.altKey && !e.shiftKey) return c.hasCancel ? 'cancel' : null;
  return null;
}
