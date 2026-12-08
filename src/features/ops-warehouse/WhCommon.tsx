import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { api } from '@/shared/api/http';
import { useEffect, useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import type { Row } from '@/features/ops-shared/ops-ui';
import { rememberDoc, type DocKind } from './recent';
import { WH, WH_PERM, useWhWrite, whKey, whTone, withQuery, words, type Detail } from './wh-api';

export const useCan = () => {
  const { principal } = useSession();
  return (p: string) => hasPermission(principal, WH_PERM(p));
};

export const col = <T extends Row>(key: string, header: string, cell: (r: T) => ReactNode, mobile = true) =>
  ({ key, header, cell, hideOnMobile: !mobile }) as Column<T>;

export const StatusBadge = ({ s, label }: { s: unknown; label?: string }) =>
  s ? (
    <Badge tone={whTone(s)}>
      {label ? `${label}: ` : ''}
      {words(s)}
    </Badge>
  ) : null;

/** Loads `{kind}/{id}` and remembers it in the recent-documents list. */
export function useDoc<T = Detail>(kind: string, numberField?: string) {
  const { id } = useParams({ strict: false });
  const docId = String(id ?? '');
  const q = useQuery<T>({
    queryKey: [...whKey, `${WH}/${kind}/${encodeURIComponent(docId)}`],
    enabled: !!docId,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(`${WH}/${kind}/${encodeURIComponent(docId)}`, { signal }),
  });
  const header = (q.data as unknown as Detail | undefined)?.header ?? (q.data as unknown as Row | undefined);
  const number = numberField ? header?.[numberField] : undefined;
  useEffect(() => {
    if (q.data && numberField) rememberDoc(kind as DocKind, docId, number);
  }, [q.data, kind, docId, number, numberField]);
  return { id: docId, q };
}

/** Frame for a warehouse document page: crumbs, loading and errors (404 = not found or not yours). */
export function DocFrame<T>({
  q,
  what,
  children,
}: {
  q: { data?: T; error: unknown };
  what: string;
  children: (data: T) => ReactNode;
}) {
  const crumbs = [{ label: 'Warehouse', to: '/ops/warehouse' }, { label: what }];
  if (q.error)
    return (
      <div>
        <PageHeader title={what} crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title={`Loading ${what.toLowerCase()}…`} />;
  return <div className="space-y-5">{children(q.data)}</div>;
}

export function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-title-s font-semibold">{title}</h2>
          {action}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}

export interface QueryAction {
  title: string;
  description: string;
  path: string;
  /** Query values sent with the request (concurrency stamp …). */
  query: Record<string, string>;
  /** Ask for a reason, sent as ?reason= */
  reason?: boolean;
  confirmLabel: string;
  danger?: boolean;
  done: string;
  onDone?: (r: Row | undefined) => void;
}

/** Actions the server binds from the query string only (confirm, submit, issue, review, cancel). */
export function QueryActionDialog({
  action,
  onClose,
  write: given,
}: {
  action?: QueryAction;
  onClose: () => void;
  /** Write of the calling area (reloads that area's data); defaults to the warehouse. */
  write?: ReturnType<typeof useWhWrite>;
}) {
  const own = useWhWrite();
  const write = given ?? own;
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  return (
    <Dialog
      open={!!action}
      onClose={() => {
        write.reset();
        setReason('');
        setProblem(undefined);
        onClose();
      }}
      title={action?.title ?? ''}
      description={action?.description}
    >
      {action ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (action.reason && !reason.trim()) return setProblem('Give a reason.');
            write.mutate(
              {
                method: 'post',
                path: withQuery(action.path, {
                  ...action.query,
                  ...(action.reason ? { reason: reason.trim() } : {}),
                }),
              },
              {
                onSuccess: (r) => {
                  toast({ title: action.done });
                  setReason('');
                  onClose();
                  action.onDone?.(r);
                },
              },
            );
          }}
        >
          {action.reason ? (
            <TextareaField
              label="Reason"
              required
              rows={2}
              value={reason}
              error={problem}
              onChange={(e) => setReason(e.target.value)}
            />
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex gap-2">
            <Button type="submit" variant={action.danger ? 'danger' : 'primary'} disabled={write.isPending}>
              {action.confirmLabel}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Back
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

/** Read-only table of record rows with a fixed column list. */
export function RowsTable({
  caption,
  rows,
  columns,
  empty = 'Nothing yet',
}: {
  caption: string;
  rows: Row[];
  columns: Column<Row>[];
  empty?: string;
}) {
  return (
    <DataTable
      caption={caption}
      rows={rows}
      rowKey={(r) => String(r.id ?? r.stockIdentityId ?? JSON.stringify(r).slice(0, 80))}
      emptyTitle={empty}
      columns={columns}
    />
  );
}
