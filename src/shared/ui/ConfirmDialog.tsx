import { useState, type ReactNode } from 'react';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { StatusMessage } from './StatusMessage';

/** Confirmation for an action that cannot be undone from this screen (remove, deactivate, discard). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Keep it',
  pending,
  error,
  errorTitle,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pending?: boolean;
  error?: unknown;
  /** Overrides the standard message for `error` (e.g. the server's reason a delete was refused). */
  errorTitle?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <Dialog open={open} onClose={onClose} title={title} size="sm">
      <div className="space-y-4">
        <p className="text-body-s">{message}</p>
        {error ? (
          <StatusMessage
            kind="error"
            title={errorTitle ?? userMessageFor(error)}
            description={ref ? `Reference for support: ${ref}` : undefined}
          />
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant="danger" busy={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * "Discard changes?" before leaving a form with unsaved changes. `guard(leave)` runs `leave` at once
 * when nothing changed, otherwise asks first; render `dialog` somewhere in the form.
 */
export function useDiscardGuard(dirty: boolean) {
  const [pending, setPending] = useState<(() => void) | null>(null);
  return {
    asking: !!pending,
    guard: (leave: () => void) => (dirty ? setPending(() => leave) : leave()),
    dialog: (
      <ConfirmDialog
        open={!!pending}
        title="Discard changes?"
        message="Your changes on this form have not been saved and will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onClose={() => setPending(null)}
        onConfirm={() => {
          const leave = pending;
          setPending(null);
          leave?.();
        }}
      />
    ),
  };
}
