import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge, type Tone } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { RowActions } from '@/shared/ui/RowActions';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { ActionDialog, useOpsWrite, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  DOMAINS,
  EXC,
  EXC_PERM,
  SEVERITIES,
  canAssign,
  canResolveHere,
  domainLabel,
  resolveBody,
  resolvePath,
  resolveProblem,
  resolvedOnSource,
  sourceLink,
  type CentralException,
  type ExceptionPage,
  type ResolveForm,
} from './exceptions-api';

const KEY = ['ops', 'exceptions'] as const;
const PAGE = 25;
const CUSTOMER = { resource: 'customers', value: 'id' };
const WAREHOUSE = { resource: 'warehouses', value: 'id' };
const USER = { resource: 'employees', value: 'linkedUserId' };
const words = (s: string | null | undefined) => String(s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');
const sevTone = (s: string): Tone =>
  s === 'Critical' || s === 'High' ? 'danger' : s === 'Medium' ? 'warning' : 'neutral';
const statusTone = (s: string): Tone =>
  /resolved|closed/i.test(s) ? 'success' : /open/i.test(s) ? 'warning' : 'info';

/**
 * BE-039 — /ops/exceptions: every operational exception in one register, with assignment, and resolve
 * here for the sources the server lets this register resolve (R3-OPS); others link to their own screen.
 */
export function ExceptionsRegisterPage() {
  const { principal } = useSession();
  const canView = hasPermission(principal, EXC_PERM.view);
  const canAssignPerm = hasPermission(principal, EXC_PERM.assign);
  const empty = {
    domain: '',
    status: '',
    severity: '',
    ownerUserId: '',
    customerId: '',
    warehouseId: '',
    fromDate: '',
    toDate: '',
  };
  const [f, setF] = useState(empty);
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof empty) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setPage(1);
  };
  const q = useQuery({
    queryKey: [...KEY, f, page],
    enabled: canView,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api.get<ExceptionPage>(EXC, {
        signal,
        query: { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, pageSize: PAGE },
      }),
  });
  const users = useNames(USER);
  const write = useOpsWrite(KEY);
  const [action, setAction] = useState<ActionSpec>();
  const [resolving, setResolving] = useState<CentralException>();
  const has = (p: string) => hasPermission(principal, p);

  if (!canView)
    return (
      <div>
        <PageHeader title="Exceptions" />
        <StatusMessage kind="denied" title="You do not have permission to view exceptions" />
      </div>
    );

  const assign = (e: CentralException): ActionSpec => ({
    title: e.ownerUserId ? 'Reassign exception' : 'Assign exception',
    description: `${domainLabel(e.sourceDomain)} · ${words(e.exceptionType)}${e.sourceReference ? ` · ${e.sourceReference}` : ''}`,
    schema: 'AssignCentralExceptionRequest',
    include: ['ownerUserId', 'reason', 'dueDateUtc'],
    required: ['ownerUserId', 'reason'],
    extra: { concurrencyStamp: e.concurrencyStamp },
    initial: { ownerUserId: e.ownerUserId ?? '' },
    lookups: { ownerUserId: USER },
    labels: { ownerUserId: 'Assign to', reason: 'Why', dueDateUtc: 'Due by' },
    path: `${EXC}/${encodeURIComponent(e.id)}/assign`,
    submitLabel: 'Assign',
    done: 'Exception assigned',
  });
  const total = Number(q.data?.totalCount ?? 0);
  return (
    <ListPage
      title="Exceptions"
      description="Receiving and dispatch discrepancies, purchase variances, billing and portal exceptions in one place. Billing exceptions can be resolved here; the others are resolved on their own screen from the source link."
      filterCount={Object.values(f).filter(Boolean).length}
      onClearFilters={() => {
        setF(empty);
        setPage(1);
      }}
      filters={
        <>
          <PickField
            label="Area"
            options={[
              { value: '', label: 'All areas' },
              ...Object.entries(DOMAINS).map(([value, label]) => ({ value, label })),
            ]}
            value={f.domain}
            onChange={set('domain')}
          />
          <PickField
            label="Status"
            options={[
              { value: '', label: 'All' },
              { value: 'Open', label: 'Open' },
              { value: 'Resolved', label: 'Resolved' },
            ]}
            value={f.status}
            onChange={set('status')}
          />
          <PickField
            label="Severity"
            options={[{ value: '', label: 'All' }, ...SEVERITIES.map((s) => ({ value: s, label: s }))]}
            value={f.severity}
            onChange={set('severity')}
          />
          <LookupPick
            label="Owner"
            spec={USER}
            value={f.ownerUserId}
            onChange={set('ownerUserId')}
            allLabel="Anyone"
          />
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={f.customerId}
            onChange={set('customerId')}
            allLabel="All customers"
          />
          <LookupPick
            label="Warehouse"
            spec={WAREHOUSE}
            value={f.warehouseId}
            onChange={set('warehouseId')}
            allLabel="All warehouses"
          />
          <TextField
            label="From"
            type="date"
            value={f.fromDate}
            onChange={(e) => set('fromDate')(e.target.value)}
          />
          <TextField
            label="To"
            type="date"
            value={f.toDate}
            onChange={(e) => set('toDate')(e.target.value)}
          />
        </>
      }
    >
      <Card>
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Exceptions"
          exportName="Exceptions"
          rows={q.data?.items ?? []}
          loading={q.isPending}
          rowKey={(e) => e.id}
          emptyTitle="No exceptions"
          emptyDescription="Nothing needs attention for these filters."
          columns={[
            {
              key: 'x',
              header: 'Exception',
              cell: (e) => (
                <span>
                  <span className="font-medium">{words(e.exceptionType) || 'Exception'}</span>
                  <span className="block text-caption text-fg-muted">
                    {domainLabel(e.sourceDomain)}
                    {e.description ? ` · ${e.description}` : ''}
                  </span>
                </span>
              ),
            },
            {
              key: 'src',
              header: 'Source',
              cell: (e) => {
                const link = sourceLink(e);
                const label = e.sourceReference || words(e.sourceResourceType);
                return link ? (
                  <Link to={link.to} params={link.params} className="font-medium text-brand">
                    {label}
                  </Link>
                ) : (
                  label
                );
              },
            },
            {
              key: 'sev',
              header: 'Severity',
              cell: (e) => <Badge tone={sevTone(e.severity)}>{e.severity}</Badge>,
            },
            {
              key: 'st',
              header: 'Status',
              cell: (e) => {
                if (!resolvedOnSource(e)) return <Badge tone={statusTone(e.status)}>{words(e.status)}</Badge>;
                const link = sourceLink(e);
                return (
                  <span>
                    <Badge tone={statusTone(e.status)}>{words(e.status)}</Badge>
                    <span className="mt-1 block text-caption text-fg-muted">
                      {link ? (
                        <Link
                          to={link.to}
                          params={link.params}
                          className="text-brand underline"
                          aria-label={`Resolve on source screen: ${words(e.exceptionType) || 'exception'}`}
                        >
                          Resolve on source screen
                        </Link>
                      ) : (
                        `Resolved in ${domainLabel(e.sourceDomain)}`
                      )}
                    </span>
                  </span>
                );
              },
            },
            {
              key: 'own',
              header: 'Owner',
              hideOnMobile: true,
              cell: (e) =>
                e.ownerUserId ? (
                  <span>
                    {users[e.ownerUserId] ?? 'Assigned'}
                    {e.dueDateUtc ? (
                      <span className="block text-caption text-fg-muted">Due {formatDate(e.dueDateUtc)}</span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-fg-muted">Not assigned</span>
                ),
            },
            { key: 't', header: 'Raised', hideOnMobile: true, cell: (e) => formatDateTime(e.createdAtUtc) },
            {
              key: 'a',
              header: <span className="sr-only">Actions</span>,
              align: 'right',
              cell: (e) => {
                const actions = [
                  ...(canResolveHere(e, has)
                    ? [{ kind: 'other' as const, verb: 'Resolve', onClick: () => setResolving(e) }]
                    : []),
                  ...(canAssignPerm && canAssign(e)
                    ? [
                        {
                          kind: 'other' as const,
                          verb: e.ownerUserId ? 'Reassign' : 'Assign',
                          onClick: () => setAction(assign(e)),
                        },
                      ]
                    : []),
                ];
                return actions.length ? (
                  <RowActions record={`exception ${words(e.exceptionType)}`} actions={actions} />
                ) : null;
              },
            },
          ]}
          footer={
            total > PAGE ? (
              <Pagination page={page} pageSize={PAGE} total={total} onPageChange={setPage} />
            ) : null
          }
        />
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      {resolving ? (
        <ResolveDialog exception={resolving} write={write} onClose={() => setResolving(undefined)} />
      ) : null}
    </ListPage>
  );
}

/** POST /operations/exceptions/{id}/resolve — a reason or notes, an optional evidence reference. */
function ResolveDialog({
  exception: e,
  write,
  onClose,
}: {
  exception: CentralException;
  write: ReturnType<typeof useOpsWrite>;
  onClose: () => void;
}) {
  const toast = useToast();
  const [f, setF] = useState<ResolveForm>({ reason: '', resolutionNotes: '', evidenceReference: '' });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof ResolveForm) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const close = () => {
    write.reset();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={close}
      title="Resolve exception"
      description={`${domainLabel(e.sourceDomain)} · ${words(e.exceptionType)}${e.sourceReference ? ` · ${e.sourceReference}` : ''}. Give the reason or the resolution notes; the evidence reference is optional.`}
      size="lg"
      dirty={!!(f.reason || f.resolutionNotes || f.evidenceReference)}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (write.isPending) return;
          const p = resolveProblem(f);
          setProblem(p);
          if (p) return;
          write.mutate(
            { method: 'post', path: resolvePath(e.id), body: resolveBody(e, f) },
            {
              onSuccess: () => {
                toast({ title: 'Exception resolved' });
                onClose();
              },
            },
          );
        }}
      >
        <TextField label="Reason" value={f.reason} onChange={(x) => set('reason')(x.target.value)} />
        <TextareaField
          label="Resolution notes"
          value={f.resolutionNotes}
          onChange={(x) => set('resolutionNotes')(x.target.value)}
        />
        <TextField
          label="Evidence reference"
          hint="Optional, e.g. a ticket or document number."
          value={f.evidenceReference}
          onChange={(x) => set('evidenceReference')(x.target.value)}
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={write.isPending}>
            Resolve
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
