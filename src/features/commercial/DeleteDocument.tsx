import { useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useToast } from '@/shared/ui/Toast';
import { comKey, comPath, withQuery } from './commercial-api';
import { serverReason } from './enquiry-edit-save';

/**
 * ENQ-FULL-1 — delete an enquiry or a draft quotation (soft delete, AENIX 803bfd5):
 *   DELETE /api/v1/commercial/enquiries/{id}?concurrencyStamp=…  (commercial.enquiry.delete)
 *   DELETE /api/v1/commercial/quotations/{id}?concurrencyStamp=… (commercial.quotation.delete)
 * The server refuses (409) when the document is linked (a quotation or sales order for an enquiry; a
 * sales order, contract or job for a quotation), when a quotation is not Draft, or when the stamp is
 * stale; the dialog shows its reason. On success the record leaves every list.
 */
export type DeleteKind = 'enquiries' | 'quotations';
export interface DeleteTarget {
  id: string;
  number: string;
  concurrencyStamp: string;
}

const LIST: Record<DeleteKind, string> = { enquiries: '/crm/enquiries', quotations: '/crm/quotations' };

export function useDeleteDocument(kind: DeleteKind) {
  const [target, setTarget] = useState<DeleteTarget>();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const del = useMutation({
    mutationFn: (t: DeleteTarget) =>
      api.delete<unknown>(withQuery(comPath(kind, t.id), { concurrencyStamp: t.concurrencyStamp })),
  });
  const close = () => {
    setTarget(undefined);
    del.reset();
  };
  return {
    ask: (t: DeleteTarget) => {
      del.reset();
      setTarget(t);
    },
    dialog: (
      <ConfirmDialog
        open={!!target}
        title={`Delete ${target?.number ?? ''}?`}
        message={`Delete ${target?.number ?? ''}? It will be removed from all lists.`}
        confirmLabel="Delete"
        pending={del.isPending}
        error={del.error}
        errorTitle={del.error ? serverReason(del.error) : undefined}
        onClose={close}
        onConfirm={() => {
          if (!target || del.isPending) return;
          del.mutate(target, {
            onSuccess: () => {
              toast({ title: `${target.number} deleted` });
              setTarget(undefined);
              // Leave the record first, then drop its cached reads and refresh every commercial list.
              void navigate({ to: LIST[kind] }).then(() => {
                qc.removeQueries({
                  queryKey: comKey,
                  predicate: (q) => String(q.queryKey[1]).includes(`/${target.id}`),
                });
                void qc.invalidateQueries({ queryKey: comKey });
              });
            },
          });
        }}
      />
    ),
  };
}
