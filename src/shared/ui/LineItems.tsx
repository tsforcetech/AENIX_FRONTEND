import { Info, PencilLine, Trash2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { Button } from './Button';
import type { Column } from './DataTable';
import { Dialog } from './Dialog';
import { StatusMessage } from './StatusMessage';
import { editLineLabel, removeLineLabel, removeQuestion, type LineGate } from './line-items';

/**
 * The shared line-actions pattern (FE-INT-07-G): a pencil (Edit) and a bin (Remove) on every line of a
 * saved transaction, a confirmation before removing, and one plain note when a change is not available.
 * Screens decide the gates with `lineGate` (line-items.ts) and open their own editor for the fields
 * their API accepts.
 */

const iconBtn =
  'inline-flex size-8 items-center justify-center rounded-lg text-fg-secondary transition-colors [&_svg]:size-4';

function IconAction({
  label,
  gate,
  icon,
  danger,
  onClick,
}: {
  label: string;
  gate: LineGate;
  icon: ReactNode;
  danger?: boolean;
  onClick: () => void;
}) {
  const reasonId = useId();
  if (!gate.show) return null;
  if (!gate.enabled)
    return (
      <>
        {/* aria-disabled keeps the button focusable so keyboard and screen-reader users get the reason. */}
        <button
          type="button"
          aria-label={label}
          aria-disabled="true"
          aria-describedby={reasonId}
          title={gate.reason}
          className={`${iconBtn} cursor-not-allowed opacity-50`}
          onClick={(e) => e.preventDefault()}
        >
          {icon}
        </button>
        <span id={reasonId} hidden>
          {gate.reason}
        </span>
      </>
    );
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${iconBtn} ${danger ? 'hover:bg-danger-subtle hover:text-danger' : 'hover:bg-surface-muted hover:text-fg'}`}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

export interface LineActionsProps {
  /** 1-based line number shown to the user. */
  n: number;
  /** What the line is (service or description). */
  name: string;
  edit: LineGate;
  remove: LineGate;
  onEdit?: () => void;
  onRemove?: () => void;
  /** Extra per-line buttons (Start, Complete, History …) shown before the pencil and bin. */
  children?: ReactNode;
}

export function LineActions({ n, name, edit, remove, onEdit, onRemove, children }: LineActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {children}
      <IconAction
        label={editLineLabel(n, name)}
        gate={edit}
        icon={<PencilLine aria-hidden="true" />}
        onClick={() => onEdit?.()}
      />
      <IconAction
        label={removeLineLabel(n, name)}
        gate={remove}
        icon={<Trash2 aria-hidden="true" />}
        danger
        onClick={() => onRemove?.()}
      />
    </div>
  );
}

/** A DataTable column with the line actions; `n` gives the 1-based line number of a row. */
export function lineActionsColumn<T>(o: {
  n: (row: T) => number;
  name: (row: T) => string;
  edit: (row: T) => LineGate;
  remove: (row: T) => LineGate;
  onEdit?: (row: T) => void;
  onRemove?: (row: T) => void;
  extra?: (row: T) => ReactNode;
}): Column<T> {
  return {
    key: 'line-actions',
    header: <span className="sr-only">Line actions</span>,
    align: 'right',
    cell: (row) => (
      <LineActions
        n={o.n(row)}
        name={o.name(row)}
        edit={o.edit(row)}
        remove={o.remove(row)}
        onEdit={() => o.onEdit?.(row)}
        onRemove={() => o.onRemove?.(row)}
      >
        {o.extra?.(row)}
      </LineActions>
    ),
  };
}

/** True when any row would show an action, so screens can drop an empty actions column. */
export const anyLineAction = (gates: LineGate[]) => gates.some((g) => g.show);

/** The one-line explanation above a line table when changing lines is not available. */
export function LinesNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-start gap-3 rounded-lg border border-border-subtle bg-surface-muted p-3 text-body-s"
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-muted" />
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function LineErrorNote({ error }: { error: unknown }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="error"
      title={userMessageFor(error)}
      description={id ? `Reference for support: ${id}` : undefined}
    />
  );
}

/** "Remove <name> from this <noun>?" — confirm, then the screen calls its API. */
export function RemoveLineDialog({
  name,
  noun,
  detail,
  pending,
  error,
  problem,
  onConfirm,
  onClose,
}: {
  name: string;
  /** "quotation", "sales order", "purchase order", "draft invoice" … */
  noun: string;
  detail?: ReactNode;
  pending?: boolean;
  error?: unknown;
  /** A check the screen made before calling the API (shown as an alert). */
  problem?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={onClose} title={removeQuestion(name, noun)} size="sm">
      <div className="space-y-4">
        <p className="text-body-s text-fg-muted">
          {detail ?? 'The line is removed and the totals are worked out again.'}
        </p>
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {error ? <LineErrorNote error={error} /> : null}
        <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Keep line
          </Button>
          <Button type="button" variant="danger" busy={pending} onClick={onConfirm}>
            Remove line
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
