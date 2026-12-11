import clsx from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * UX-002-C standard item table: Item / service details · Quantity · Rate · Discount · Tax · Amount
 * (screens pass only the columns their DTO has). In new and draft editors the cells are inputs, each
 * row has a bin, and "Add new row" sits under the table. On saved documents the same table shows the
 * values and, where the API allows, the FE-INT-07-G pencil and bin (`actions`).
 */
export interface ItemColumn {
  key: string;
  header: ReactNode;
  align?: 'left' | 'right';
  /** CSS width (e.g. "8rem" or "30%"). */
  width?: string;
  required?: boolean;
}

export const itemHeaderCell =
  'px-3 py-2.5 text-left text-caption font-semibold uppercase tracking-wide text-fg-muted';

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
}) {
  const extraCols = (numbered ? 1 : 0) + (onRemove || actions ? 1 : 0);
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
                  style={{ width: c.width }}
                >
                  {c.header}
                  {c.required ? (
                    <span aria-hidden="true" className="text-brand">
                      {' '}
                      *
                    </span>
                  ) : null}
                </th>
              ))}
              {onRemove || actions ? (
                <th scope="col" className={clsx(itemHeaderCell, 'w-12')}>
                  <span className="sr-only">{onRemove ? 'Remove' : actionsHeader}</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && empty ? (
              <tr>
                <td colSpan={columns.length + extraCols} className="px-3 py-8 text-center text-fg-muted">
                  {empty}
                </td>
              </tr>
            ) : null}
            {rows.map((r, i) => (
              <tr
                key={rowKey(r, i)}
                className={clsx(
                  'border-t border-border-subtle align-top first:border-t-0',
                  invalid?.(i) && 'bg-danger-subtle/40',
                )}
              >
                {numbered ? <td className="px-3 py-3 tabular-nums text-fg-muted">{i + 1}</td> : null}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={clsx('px-3 py-2', c.align === 'right' && 'text-right tabular-nums')}
                  >
                    {cell(r, c, i)}
                  </td>
                ))}
                {onRemove ? (
                  <td className="px-2 py-2 text-right">
                    <RemoveRowButton
                      label={removeLabel(i)}
                      disabled={canRemove ? !canRemove(i) : false}
                      onClick={() => onRemove(i)}
                    />
                  </td>
                ) : actions ? (
                  <td className="px-2 py-1.5 text-right">{actions(r, i)}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onAdd || below ? (
        <div className="flex flex-wrap items-center gap-2">
          {onAdd ? <AddRowButton label={addLabel} onClick={onAdd} /> : null}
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
