import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useBlocker } from '@tanstack/react-router';
import { Trash2, Undo2 } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataTable } from '@/shared/ui/DataTable';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { comKey } from './commercial-api';

/**
 * R3-COM (B3): "one Edit screen, one Save" for a draft quotation or sales order is ONE atomic request —
 * PUT …/quotations/{id}/full or PUT …/sales-orders/{id}/full with the header and the complete line
 * collection (doc-full-save.ts). The server saves everything or nothing. On 200 the response is the whole
 * document with its new stamp (totals are read from it); on 400/403/404/409/422 nothing was saved, the
 * user's edits stay on the screen and the server's reason is shown (409: offer Reload). There is no
 * step-by-step fallback.
 */
/** Under a field of a saved document that the update request does not take. */
export const FIXED_NOTE = 'Can’t be changed after saving';

export function useFullSave<D extends { id: string; concurrencyStamp: string }>(o: {
  /** GET path of the document (its cache entry is replaced with the response). */
  path: string;
  /** The …/full request body for the loaded stamp. */
  build: () => unknown;
  /** Something differs from what was loaded (otherwise nothing is sent). */
  hasChanges: () => boolean;
  onSaved: (changed: boolean, doc?: D) => void;
}) {
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: (body: unknown) => api.put<D>(`${o.path}/full`, body) });
  /** Set before leaving after a save, so the leave guard lets the screen go. */
  const saved = useRef(false);
  const save = () => {
    if (m.isPending) return;
    if (!o.hasChanges()) {
      saved.current = true;
      o.onSaved(false);
      return;
    }
    m.reset();
    m.mutate(o.build(), {
      onSuccess: (doc) => {
        if (doc && typeof doc === 'object') qc.setQueryData([...comKey, o.path], doc);
        void qc.invalidateQueries({ queryKey: comKey });
        saved.current = true;
        o.onSaved(true, doc);
      },
    });
  };
  return { save, busy: m.isPending, error: m.error, saved };
}

/** A stale stamp: the document changed since it was opened. */
export const isStale = (e: unknown) => isProblemDetailsError(e) && e.status === 409;

/** Why the one Save failed (the server's words); nothing was saved and the edits are still here. */
export function FullSaveFailureNote({ error, onReload }: { error: unknown; onReload: () => void }) {
  if (isStale(error))
    return (
      <StatusMessage
        kind="error"
        title={`Could not save: ${userMessageFor(error)}`}
        description="Nothing was saved. Someone changed this document after you opened it. Your changes are still here — note them, then reload the latest version and apply them again."
        action={
          <Button type="button" variant="secondary" size="sm" onClick={onReload}>
            Reload the latest version
          </Button>
        }
      />
    );
  return (
    <StatusMessage
      kind="error"
      title={`Could not save: ${userMessageFor(error)}`}
      description="Nothing was saved. Your changes are still here — fix this and press Save again."
    />
  );
}

/**
 * Saved lines the grid does not edit (sales-order lines from a quotation or contract, quotation lines of a
 * service package): shown as saved, with Remove / Keep. A removed one is left out of the Save.
 */
export function LockedLinesTable<L extends { id: string; description: string }>({
  caption,
  note,
  lines,
  kept,
  setKept,
  quantity,
  amount,
}: {
  caption: string;
  note: ReactNode;
  lines: readonly L[];
  kept: readonly string[];
  setKept: (f: (k: string[]) => string[]) => void;
  quantity: (l: L) => string;
  amount: (l: L) => string;
}) {
  if (!lines.length) return null;
  return (
    <div className="space-y-2">
      {note}
      <DataTable
        caption={caption}
        rows={[...lines]}
        rowKey={(l) => l.id}
        emptyTitle="No lines"
        columns={[
          {
            key: 'd',
            header: 'Item / service details',
            cell: (l) => (
              <span className={kept.includes(l.id) ? '' : 'text-fg-muted line-through'}>{l.description}</span>
            ),
          },
          { key: 'q', header: 'Quantity', cell: quantity },
          { key: 'a', header: 'Amount', align: 'right', cell: amount },
          {
            key: 'x',
            header: <span className="sr-only">Line actions</span>,
            align: 'right',
            cell: (l) =>
              kept.includes(l.id) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 aria-hidden="true" />}
                  aria-label={`Remove ${l.description}`}
                  onClick={() => setKept((k) => k.filter((x) => x !== l.id))}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Undo2 aria-hidden="true" />}
                  aria-label={`Keep ${l.description}`}
                  onClick={() => setKept((k) => [...k, l.id])}
                >
                  Keep
                </Button>
              ),
          },
        ]}
      />
    </div>
  );
}

/**
 * Asks before leaving the edit screen with unsaved changes (menu, breadcrumb, Back or closing the tab).
 * Cancel and Esc in the footer already ask through FormFooter.
 */
export function LeaveGuard({ when }: { when: () => boolean }) {
  const b = useBlocker({ shouldBlockFn: () => when(), enableBeforeUnload: () => when(), withResolver: true });
  return (
    <ConfirmDialog
      open={b.status === 'blocked'}
      title="Discard changes?"
      message="Your changes on this form have not been saved and will be lost."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      onClose={() => b.reset?.()}
      onConfirm={() => b.proceed?.()}
    />
  );
}
