import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AUTO_NUMBER_HINT, autoNumber, isDuplicateNumber } from '@/shared/utils/docNumber';
import { formatDateTime } from '@/shared/utils/format';
import { ErrorNote, type Option } from '@/features/master-data/master-ui';
import type { LookupSpec } from '@/features/master-data/registry';
import { OpsForm } from './fields';

/**
 * Shared pieces of the live operations screens (jobs, purchase orders, …). Every action is a
 * contract request schema rendered by OpsForm (./fields); `extra` carries the values the user does not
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
  /** Message for this particular answer instead of `done` (e.g. a replayed conversion); undefined = `done`. */
  doneFor?: (result: Row | undefined) => string | undefined;
  /** Optional check before sending; return an error message to block the request. */
  check?: (body: Record<string, unknown>) => string | undefined;
  /**
   * A follow-up the user may choose after a particular refusal (e.g. start a separate conversion after the
   * server reports the idempotency key was used with different details). Never run automatically.
   */
  errorAction?: (error: unknown) => { label: string; description: string; onClick: () => void } | undefined;
  /** Called with the server's response after a successful write (e.g. to open the new record). */
  onDone?: (result: Row | undefined) => void;
  /** The document's own number is assigned automatically (not typed): field name and prefix, e.g. SO. */
  autoNumber?: { field: string; prefix: string };
  /** Plain labels for fields whose generated label is not clear enough. */
  labels?: Record<string, string>;
  /** Help text shown under a field. */
  hints?: Record<string, ReactNode>;
  /** "danger" for irreversible actions (cancel, reject, void): red submit button. */
  tone?: 'danger';
  /** Wording of the dismiss button, e.g. "Keep job" on a cancel dialog (default "Cancel"). */
  cancelLabel?: string;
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

/**
 * Where an auto-numbered create got to, kept per open form so a resubmit (after a lost answer or an
 * error) resends the same number with the same idempotency key instead of a fresh time-based number.
 * Needed where the server's idempotency fingerprint still includes the number (direct job create);
 * harmless where it does not (job conversions, backend 38d52f3 C9).
 */
export interface NumberPin {
  base?: Date;
  attempt: number;
}
export const newNumberPin = (): NumberPin => ({ attempt: 0 });

/**
 * Sends a create request whose document number is assigned automatically; if the server says the
 * number is taken, retries with the next suffix (up to three times). Every attempt is built by `make`
 * from the same form values, so the idempotency key in the body stays the same across retries; only the
 * number changes. With a `pin`, the number's time base is fixed and a later resubmit starts from the last
 * number sent.
 */
export function mutateNumbered(
  write: {
    mutate: (
      v: WriteVars,
      o: { onSuccess: (r: Row | undefined) => void; onError: (e: unknown) => void },
    ) => void;
  },
  prefix: string,
  make: (number: string) => WriteVars,
  opts: { onSuccess: (r: Row | undefined, number: string) => void; onError?: (e: unknown) => void },
  pin?: NumberPin,
) {
  const base = pin ? (pin.base ??= new Date()) : undefined;
  const start = pin?.attempt ?? 0;
  const go = (attempt: number) => {
    if (pin) pin.attempt = attempt;
    const n = autoNumber(prefix, attempt, base);
    write.mutate(make(n), {
      onSuccess: (r) => opts.onSuccess(r, n),
      onError: (e) => (attempt < start + 3 && isDuplicateNumber(e) ? go(attempt + 1) : opts.onError?.(e)),
    });
  };
  go(start);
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

function ErrorFollowUp({ action, error }: { action: ActionSpec; error: unknown }) {
  const next = action.errorAction?.(error);
  if (!next) return null;
  return (
    <div className="mt-4 space-y-2 border-t border-border-subtle pt-4 text-body-s">
      <p className="text-fg-muted">{next.description}</p>
      <Button type="button" variant="secondary" onClick={next.onClick}>
        {next.label}
      </Button>
    </div>
  );
}

/** The dialog that runs one ActionSpec through OpsForm and the given write mutation. */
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
      description={
        action?.autoNumber
          ? `${action.description ? `${action.description} ` : ''}The number is ${AUTO_NUMBER_HINT.toLowerCase()}`
          : action?.description
      }
      size="lg"
    >
      {action ? (
        <OpsForm
          key={action.title + action.path}
          schema={action.schema}
          include={action.include?.filter((k) => k !== action.autoNumber?.field)}
          exclude={action.autoNumber ? [...(action.exclude ?? []), action.autoNumber.field] : action.exclude}
          extra={action.extra}
          required={action.required?.filter((k) => k !== action.autoNumber?.field)}
          initial={action.initial}
          options={action.options}
          lookups={action.lookups}
          choices={action.choices}
          labels={action.labels}
          hints={action.hints}
          tone={action.tone}
          cancelLabel={action.cancelLabel}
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
            const onSuccess = (result: Row | undefined) => {
              toast({ title: action.doneFor?.(result) ?? action.done });
              onClose();
              action.onDone?.(result);
            };
            const auto = action.autoNumber;
            if (auto)
              mutateNumbered(
                write,
                auto.prefix,
                (n) => ({
                  method: action.method ?? 'post',
                  path: action.path,
                  body: { ...body, [auto.field]: n },
                }),
                { onSuccess },
              );
            else write.mutate({ method: action.method ?? 'post', path: action.path, body }, { onSuccess });
          }}
        />
      ) : null}
      {action && write.error && !write.isPending ? (
        <ErrorFollowUp action={action} error={write.error} />
      ) : null}
    </Dialog>
  );
}
