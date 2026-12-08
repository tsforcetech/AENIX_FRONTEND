import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { Dialog } from '@/shared/ui/Dialog';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime } from '@/shared/utils/format';
import { ContractForm, ErrorNote, type Option } from '@/features/master-data/master-ui';
import type { LookupSpec } from '@/features/master-data/registry';

/**
 * Shared pieces of the live operations screens (jobs, purchase orders, …). Every action is a
 * contract request schema rendered by ContractForm; `extra` carries the values the user does not
 * type (concurrency stamps, idempotency keys, ids from the record being acted on).
 */

export type Row = Record<string, unknown>;

export interface ActionSpec {
  title: string;
  description?: string;
  schema: string;
  include?: string[];
  exclude?: string[];
  extra?: Record<string, unknown>;
  required?: string[];
  initial?: Row;
  options?: Record<string, Option[]>;
  lookups?: Record<string, LookupSpec>;
  choices?: Record<string, readonly string[]>;
  method?: 'post' | 'put';
  path: string;
  submitLabel: string;
  done: string;
  /** Optional check before sending; return an error message to block the request. */
  check?: (body: Record<string, unknown>) => string | undefined;
  /** Called with the server's response after a successful write (e.g. to open the new record). */
  onDone?: (result: Row | undefined) => void;
}

export type WriteVars = { method: 'post' | 'put' | 'delete'; path: string; body?: unknown };

/** Any write in an operations area. Every write reloads the area, because stamps change on each action. */
export function useOpsWrite(key: readonly unknown[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: WriteVars) =>
      v.method === 'post'
        ? api.post<Row>(v.path, v.body)
        : v.method === 'put'
          ? api.put<Row>(v.path, v.body)
          : api.delete<Row>(v.path),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export const d = (v: unknown) => (v == null || v === '' ? '—' : String(v));
export const dt = (v: unknown) => (typeof v === 'string' && v ? formatDateTime(v) : '—');

/** One idempotency key per open form, so a retried submit never creates a duplicate. */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-s font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Loadable<T>({
  q,
  children,
}: {
  q: { data?: T; error: unknown; isPending: boolean };
  children: (data: T) => ReactNode;
}) {
  if (q.error) return <ErrorNote error={q.error} />;
  if (q.data === undefined) return <StatusMessage kind="loading" title="Loading…" />;
  return <>{children(q.data)}</>;
}

/** The dialog that runs one ActionSpec through ContractForm and the given write mutation. */
export function ActionDialog({
  action,
  onClose,
  write,
}: {
  action?: ActionSpec;
  onClose: () => void;
  write: ReturnType<typeof useOpsWrite>;
}) {
  const toast = useToast();
  return (
    <Dialog
      open={!!action}
      onClose={onClose}
      title={action?.title ?? ''}
      description={action?.description}
      size="lg"
    >
      {action ? (
        <ContractForm
          key={action.title + action.path}
          schema={action.schema}
          include={action.include}
          exclude={action.exclude}
          extra={action.extra}
          required={action.required}
          initial={action.initial}
          options={action.options}
          lookups={action.lookups}
          choices={action.choices}
          submitLabel={action.submitLabel}
          pending={write.isPending}
          error={write.error}
          onCancel={() => {
            write.reset();
            onClose();
          }}
          onSubmit={(body) => {
            const problem = action.check?.(body);
            if (problem) {
              toast({ title: problem });
              return;
            }
            write.mutate(
              { method: action.method ?? 'post', path: action.path, body },
              {
                onSuccess: (result) => {
                  toast({ title: action.done });
                  onClose();
                  action.onDone?.(result);
                },
              },
            );
          }}
        />
      ) : null}
    </Dialog>
  );
}
