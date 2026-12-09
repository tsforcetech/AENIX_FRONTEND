import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { ErrorNote } from '@/features/master-data/master-ui';

/**
 * Small presentation helpers for the live commercial screens (local to this area; candidates for
 * src/shared/ui — see docs/ux/AUDIT-COMMERCIAL.md).
 */

/** "What happens next" guidance under a record's summary. */
export function NextStep({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info/30 bg-info-subtle px-4 py-3 text-body-s"
    >
      <p className="flex items-start gap-2">
        <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-info" />
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}

/** Empty-list text: a filtered list says so and offers to clear the filters; otherwise the call to action. */
export function emptyText({
  filtered,
  onClear,
  cta,
  hint,
}: {
  filtered: boolean;
  onClear: () => void;
  cta?: ReactNode;
  hint: string;
}): ReactNode {
  if (filtered)
    return (
      <span className="flex flex-col items-center gap-3">
        <span>Nothing matches these filters.</span>
        <Button size="sm" variant="secondary" onClick={onClear}>
          Clear filters
        </Button>
      </span>
    );
  return (
    <span className="flex flex-col items-center gap-3">
      <span>{hint}</span>
      {cta}
    </span>
  );
}

/** Confirmation for an action that cannot be undone from this screen (remove, deactivate). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  pending?: boolean;
  error?: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <p className="text-body-s">{message}</p>
        {error ? <ErrorNote error={error} /> : null}
        <div className="flex gap-2">
          <Button variant="danger" busy={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Keep it
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
