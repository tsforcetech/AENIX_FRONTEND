import clsx from 'clsx';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { gridKeyAction } from './grid-keys';
import { isMultiCell, parseClipboardGrid, pastedTitle } from './grid-paste';
import { useToast } from './Toast';

/**
 * UX-002-C standard item table: Item / service details · Quantity · Rate · Discount · Tax · Amount
 * (screens pass only the columns their DTO has). In new and draft editors the cells are inputs, each
 * row has a bin, and "Add new row" sits under the table. On saved documents the same table shows the
 * values and, where the API allows, the FE-INT-07-G pencil and bin (`actions`).
 *
 * UX-008-A editing grids work like a spreadsheet: Tab moves across a line's cells, Enter moves on and
 * adds a line after the last cell of the last line, Shift+Enter (or Alt+↓) adds a line below,
 * Ctrl/⌘+Backspace removes an empty line, a multi-cell paste from Excel fills across and down, and
 * lines with a meaningful order get a drag handle and Alt+↑/↓.
 */
export interface ItemColumn {
  key: string;
  header: ReactNode;
  align?: 'left' | 'right';
  /** CSS width (e.g. "8rem" or "30%"). */
  width?: string;
  /** Narrowest the column may get (e.g. "9rem"); the table scrolls inside its card instead. */
  minWidth?: string;
  /** Kept for callers; required columns are no longer marked with an asterisk (UX-008-A). */
  required?: boolean;
}

export const itemHeaderCell =
  'px-3 py-2.5 text-left text-caption font-semibold uppercase tracking-wide text-fg-muted';

/** The editable controls of a line (cells), in Tab order, without the row tools (handle, bin). */
function rowControls(tr: Element): HTMLElement[] {
  return Array.from(
    tr.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
    ),
  ).filter((el) => !el.closest('[data-row-tool]'));
}

export interface PasteRequest {
  /** 0-based line the paste starts on. */
  row: number;
  /** `data-paste-field` of the cell the paste starts in (or its 0-based control index as text). */
  field: string;
  cells: string[][];
}

export function ItemTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  cell,
  onRemove,
  removeLabel = (i) => `Remove line ${i + 1}`,
  canRemove,
  onAdd,
  addLabel = 'Add new row',
  actions,
  actionsHeader = 'Line actions',
  numbered = true,
  minWidth = 760,
  empty,
  invalid,
  below,
  onInsert,
  onMove,
  isRowEmpty,
  onPaste,
  fieldScope = 'lines',
  keyboard,
  detail,
}: {
  caption: string;
  columns: ItemColumn[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string | number;
  cell: (row: T, column: ItemColumn, index: number) => ReactNode;
  /** Editors: remove a row (bin at the end of each row). */
  onRemove?: (index: number) => void;
  removeLabel?: (index: number) => string;
  /** Editors: false keeps the bin but disables it (e.g. the last row). */
  canRemove?: (index: number) => boolean;
  /** Editors: "Add new row" under the table. */
  onAdd?: () => void;
  addLabel?: string;
  /** Saved documents: per-row actions (FE-INT-07-G pencil and bin). */
  actions?: (row: T, index: number) => ReactNode;
  actionsHeader?: string;
  numbered?: boolean;
  minWidth?: number;
  /** Shown in place of rows when there are none. */
  empty?: ReactNode;
  /** Rows with a problem are tinted. */
  invalid?: (index: number) => boolean;
  /** Content under the table on the left (e.g. "Add package"), next to "Add new row". */
  below?: ReactNode;
  /** Editors (UX-008-A): add a line right after `index` (Shift+Enter, Alt+↓). */
  onInsert?: (index: number) => void;
  /**
   * Editors: move a line (drag handle and Alt+↑/↓). Give it only where the order means something
   * (a line order/sequence field, or lines kept in order on the client before save).
   */
  onMove?: (from: number, to: number) => void;
  /** Editors: Ctrl/⌘+Backspace removes a line that is empty. */
  isRowEmpty?: (row: T, index: number) => boolean;
  /** Editors: multi-cell paste from a spreadsheet; return the number of lines filled. */
  onPaste?: (p: PasteRequest) => number;
  /** Validation scope of the lines: line `i` is `data-field-scope="<fieldScope>.<i>"`. */
  fieldScope?: string;
  /** Spreadsheet keys (Enter, Shift+Enter, Alt+↑/↓, Ctrl+Backspace); on for editors by default. */
  keyboard?: boolean;
  /**
   * Editors: an expandable detail row under a line (e.g. a line's discount, vendor and cost). Return null
   * while it is closed. It spans the whole table and is outside the spreadsheet keys of the line.
   */
  detail?: (row: T, index: number) => { id: string; content: ReactNode } | null;
}) {
  const toast = useToast();
  const tbody = useRef<HTMLTableSectionElement>(null);
  // Where focus goes after the rows change (a new, moved or removed line): line + control index.
  const pending = useRef<{ row: number; control: number } | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const editing = keyboard ?? !!(onAdd || onRemove);
  const extraCols = (numbered ? 1 : 0) + (onRemove || actions ? 1 : 0) + (onMove ? 1 : 0);

  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    const tr = tbody.current?.querySelector(`tr[data-row-index="${p.row}"]`);
    if (!tr) return;
    const ctrls = rowControls(tr);
    (ctrls[Math.min(p.control, ctrls.length - 1)] ?? ctrls[0])?.focus();
  });

  const locate = (target: EventTarget | null) => {
    const el = target instanceof HTMLElement ? target : null;
    const tr = el?.closest<HTMLTableRowElement>('tr[data-row-index]');
    if (!el || !tr || !tbody.current?.contains(tr)) return undefined;
    const row = Number(tr.dataset.rowIndex);
    const ctrls = rowControls(tr);
    return { el, tr, row, ctrls, control: ctrls.indexOf(el) };
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (!editing || e.defaultPrevented || e.nativeEvent.isComposing) return;
    const at = locate(e.target);
    if (!at || at.control < 0) return;
    const { el, row, ctrls, control } = at;
    const a = gridKeyAction(e, {
      lastCell: control === ctrls.length - 1,
      lastRow: row === rows.length - 1,
      canAdd: !!onAdd,
      canInsert: !!onInsert,
      canMove: !!onMove,
      canRemoveEmpty: !!onRemove && !!isRowEmpty?.(rows[row]!, row) && (canRemove ? canRemove(row) : true),
      popupOpen: el.getAttribute('aria-expanded') === 'true',
      ownsEnter: el.tagName === 'TEXTAREA',
    });
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (a.type === 'next') {
      const next =
        ctrls[control + 1] ??
        (tbody.current?.querySelector(`tr[data-row-index="${row + 1}"]`)
          ? rowControls(tbody.current.querySelector(`tr[data-row-index="${row + 1}"]`)!)[0]
          : undefined);
      next?.focus();
    } else if (a.type === 'add') {
      pending.current = { row: rows.length, control: 0 };
      onAdd?.();
    } else if (a.type === 'insert') {
      pending.current = { row: row + 1, control: 0 };
      if (onInsert) onInsert(row);
      else onAdd?.();
    } else if (a.type === 'move') {
      const to = row + a.by;
      if (to < 0 || to >= rows.length) return;
      pending.current = { row: to, control };
      onMove?.(row, to);
    } else if (a.type === 'remove') {
      pending.current = { row: Math.max(0, row - 1), control };
      onRemove?.(row);
    }
  };

  const onPasteCells = (e: ClipboardEvent<HTMLTableSectionElement>) => {
    if (!onPaste) return;
    const text = e.clipboardData.getData('text/plain');
    if (!text || !isMultiCell(text)) return;
    const at = locate(e.target);
    if (!at) return;
    const field = at.el.closest('[data-paste-field]')?.getAttribute('data-paste-field') ?? String(at.control);
    e.preventDefault();
    const n = onPaste({ row: at.row, field, cells: parseClipboardGrid(text) });
    if (n > 0) toast({ title: pastedTitle(n) });
  };

  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= rows.length) return;
    onMove?.(from, to);
  };

  return (
    <div className="space-y-3" data-item-table="">
      <div
        className="relative overflow-x-auto rounded-xl border border-border-subtle"
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className="w-full text-body-s" style={{ minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-border-subtle bg-surface-muted/70">
            <tr>
              {onMove ? (
                <th scope="col" className={clsx(itemHeaderCell, 'w-9 px-1')}>
                  <span className="sr-only">Order</span>
                </th>
              ) : null}
              {numbered ? (
                <th scope="col" className={clsx(itemHeaderCell, 'w-10')}>
                  #
                </th>
              ) : null}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={clsx(itemHeaderCell, c.align === 'right' && 'text-right')}
                  style={{ width: c.width, minWidth: c.minWidth }}
                >
                  {c.header}
                </th>
              ))}
              {onRemove || actions ? (
                <th scope="col" className={clsx(itemHeaderCell, 'w-12')}>
                  <span className="sr-only">{onRemove ? 'Remove' : actionsHeader}</span>
                </th>
              ) : null}
            </tr>
          </thead>
          {/* Keys and paste bubble up from the cell inputs (the controls); the body only routes them. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <tbody ref={tbody} onKeyDown={onKeyDown} onPaste={onPasteCells}>
            {rows.length === 0 && empty ? (
              <tr>
                <td colSpan={columns.length + extraCols} className="px-3 py-8 text-center text-fg-muted">
                  {empty}
                </td>
              </tr>
            ) : null}
            {rows.map((r, i) => {
              const more = detail?.(r, i);
              return (
                <Fragment key={rowKey(r, i)}>
                  <tr
                    data-row-index={i}
                    data-field-scope={editing ? `${fieldScope}.${i}` : undefined}
                    onDragOver={
                      onMove && drag
                        ? (e) => {
                            e.preventDefault();
                            if (drag.over !== i) setDrag({ ...drag, over: i });
                          }
                        : undefined
                    }
                    onDrop={
                      onMove && drag
                        ? (e) => {
                            e.preventDefault();
                            moveTo(drag.from, i);
                            setDrag(null);
                          }
                        : undefined
                    }
                    className={clsx(
                      'border-t border-border-subtle align-top first:border-t-0',
                      invalid?.(i) && 'bg-danger-subtle/40',
                      drag?.from === i && 'opacity-50',
                      drag &&
                        drag.over === i &&
                        drag.from !== i &&
                        'shadow-[inset_0_2px_0_var(--color-brand)]',
                    )}
                  >
                    {onMove ? (
                      <td className="px-1 py-2" data-row-tool="">
                        <button
                          type="button"
                          draggable
                          aria-label={`Move line ${i + 1}`}
                          title="Drag to reorder, or Alt+↑ / Alt+↓"
                          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(i));
                            setDrag({ from: i, over: i });
                          }}
                          onDragEnd={() => setDrag(null)}
                          onKeyDown={(e) => {
                            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                            e.preventDefault();
                            const to = i + (e.key === 'ArrowUp' ? -1 : 1);
                            if (to < 0 || to >= rows.length) return;
                            onMove(i, to);
                            requestAnimationFrame(() =>
                              tbody.current
                                ?.querySelector<HTMLButtonElement>(
                                  `tr[data-row-index="${to}"] [data-row-handle]`,
                                )
                                ?.focus(),
                            );
                          }}
                          data-row-handle=""
                          className="inline-flex size-8 cursor-grab items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg active:cursor-grabbing [&_svg]:size-4"
                        >
                          <GripVertical aria-hidden="true" />
                        </button>
                      </td>
                    ) : null}
                    {numbered ? <td className="px-3 py-3 tabular-nums text-fg-muted">{i + 1}</td> : null}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        data-col={c.key}
                        className={clsx('px-3 py-2', c.align === 'right' && 'text-right tabular-nums')}
                      >
                        {cell(r, c, i)}
                      </td>
                    ))}
                    {onRemove ? (
                      <td className="px-2 py-2 text-right" data-row-tool="">
                        <RemoveRowButton
                          label={removeLabel(i)}
                          disabled={canRemove ? !canRemove(i) : false}
                          onClick={() => onRemove(i)}
                        />
                      </td>
                    ) : actions ? (
                      <td className="px-2 py-1.5 text-right" data-row-tool="">
                        {actions(r, i)}
                      </td>
                    ) : null}
                  </tr>
                  {more ? (
                    <tr
                      id={more.id}
                      data-detail-row=""
                      className="border-t border-dashed border-border-subtle"
                    >
                      <td colSpan={columns.length + extraCols} className="bg-surface-muted/40 px-3 py-3">
                        {more.content}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {onAdd || below ? (
        <div className="flex flex-wrap items-center gap-2">
          {onAdd ? (
            <AddRowButton
              label={addLabel}
              onClick={() => {
                pending.current = { row: rows.length, control: 0 };
                onAdd();
              }}
            />
          ) : null}
          {below}
        </div>
      ) : null}
    </div>
  );
}

export function AddRowButton({ label = 'Add new row', onClick }: { label?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-subtle px-3 text-caption font-medium text-brand transition-colors hover:bg-brand/10 [&_svg]:size-4"
    >
      <Plus aria-hidden="true" />
      {label}
    </button>
  );
}

export function RemoveRowButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={disabled ? 'A document needs at least one line' : label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-danger-subtle hover:text-danger disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-fg-muted [&_svg]:size-4"
    >
      <Trash2 aria-hidden="true" />
    </button>
  );
}

/** A read-only cell value stacked over a muted second line (e.g. service name over code). */
export function ItemDetails({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="font-medium text-fg">{title}</span>
      {detail ? <span className="block text-caption text-fg-muted">{detail}</span> : null}
    </div>
  );
}
