import { Link, useParams } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { useSession } from '@/shared/auth/session';
import {
  contractFields,
  humanize,
  initialValues,
  toRequestBody,
  validate,
  type ContractField,
  type FormValues,
} from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import {
  filterRows,
  isActiveRow,
  PAGE_SIZE,
  useCreateMaster,
  useLookup,
  useMasterLifecycle,
  useMasterList,
  useUpdateMaster,
  type MasterRow,
  type StatusFilter,
} from './master-api';
import { MASTER_RESOURCES as MASTER_LIST, masterResource, type MasterResource } from './registry';

function ErrorNote({ error }: { error: unknown }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="error"
      title={userMessageFor(error)}
      description={id ? `Reference for support: ${id}` : undefined}
    />
  );
}

const isConflict = (e: unknown) => isProblemDetailsError(e) && e.status === 409;

function ConflictNote() {
  return (
    <StatusMessage
      kind="error"
      title="This record was changed by someone else"
      description="The list has been reloaded. Close this dialog, open the latest version and apply your change again."
    />
  );
}

function display(v: unknown): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return v.slice(0, 10);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** Shows a lookup id as its option label when the lookup is loaded. */
function LookupCell({ r, field, value }: { r: MasterResource; field: string; value: unknown }) {
  const spec = r.lookups?.[field];
  const { principal } = useSession();
  const lookupDef = spec ? masterResource(spec.resource) : undefined;
  const q = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && (!lookupDef || hasPermission(principal, lookupDef.view)),
  );
  if (value == null || value === '') return <>—</>;
  const hit = q.data?.options.find((o) => o.value === String(value));
  return <>{hit ? hit.label : display(value)}</>;
}

/** Generic, contract-driven master screen (FE-INT-02-A). */
export function GenericMasterPage() {
  const { resource } = useParams({ strict: false });
  const r = masterResource(String(resource ?? ''));
  if (!r) {
    return (
      <div>
        <PageHeader title="Not found" />
        <StatusMessage kind="empty" title="This master does not exist" />
      </div>
    );
  }
  return <MasterScreen key={r.key} r={r} />;
}

function MasterScreen({ r }: { r: MasterResource }) {
  const { principal } = useSession();
  const canView = hasPermission(principal, r.view);
  const canManage = hasPermission(principal, r.manage);
  const [status, setStatus] = useState<StatusFilter>(r.activeField ? 'active' : 'all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const list = useMasterList(r, { search, status, page });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<MasterRow>();
  const [lifecycle, setLifecycle] = useState<{ row: MasterRow; action: 'activate' | 'deactivate' }>();

  const rows = list.data
    ? r.paged
      ? list.data.rows
      : filterRows(r, list.data.rows, { search, status })
    : undefined;
  const canEdit = canManage && !!r.update;
  const lifecycleFor = (row: MasterRow): 'activate' | 'deactivate' | null => {
    if (!canManage || !row.id || !row.concurrencyStamp) return null;
    const active = isActiveRow(r, row);
    if (active && r.deactivate) return 'deactivate';
    if (!active && r.activate) return 'activate';
    return null;
  };

  const extra = (r.columns ?? []).map<Column<MasterRow>>((c) => ({
    key: c,
    header: humanize(c),
    hideOnMobile: true,
    cell: (row) => (r.lookups?.[c] ? <LookupCell r={r} field={c} value={row[c]} /> : display(row[c])),
  }));
  const columns: Column<MasterRow>[] = [
    {
      key: 'code',
      header: humanize(r.codeField),
      cell: (row) => <span className="font-mono text-[13px]">{display(row[r.codeField])}</span>,
    },
    {
      key: 'name',
      header: humanize(r.nameField),
      cell: (row) =>
        r.lookups?.[r.nameField] ? (
          <LookupCell r={r} field={r.nameField} value={row[r.nameField]} />
        ) : (
          <span className="font-medium">{display(row[r.nameField])}</span>
        ),
    },
    ...extra,
    ...(r.activeField
      ? [
          {
            key: 'status',
            header: 'Status',
            cell: (row: MasterRow) => <StatusBadge status={isActiveRow(r, row) ? 'Active' : 'Inactive'} />,
          },
        ]
      : []),
    ...(canEdit || (canManage && (r.deactivate || r.activate))
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            cell: (row: MasterRow) => {
              const label = display(row[r.codeField]);
              const act = lifecycleFor(row);
              return (
                <div className="flex justify-end gap-2">
                  {canEdit && row.id ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Edit ${label}`}
                      onClick={() => setEditing(row)}
                    >
                      Edit
                    </Button>
                  ) : null}
                  {act ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`${act === 'activate' ? 'Activate' : 'Deactivate'} ${label}`}
                      onClick={() => setLifecycle({ row, action: act })}
                    >
                      {act === 'activate' ? 'Activate' : 'Deactivate'}
                    </Button>
                  ) : null}
                </div>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title={r.title}
        crumbs={[{ label: 'Masters', to: '/setup' }, { label: r.title }]}
        description={`${r.ids.join(', ')} · Connected to the AENIX server.${r.create ? '' : ' Read-only: the server offers no create action for this master.'}`}
        actions={
          canManage && r.create ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
              New
            </Button>
          ) : null
        }
      />
      {!canView ? (
        <StatusMessage kind="denied" title={`You do not have permission to view ${r.title.toLowerCase()}`} />
      ) : (
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-3">
            {r.activeField ? (
              <Tabs
                label="Status"
                value={status}
                onChange={(v) => {
                  setStatus(v as StatusFilter);
                  setPage(1);
                }}
                items={[
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                  { value: 'all', label: 'All' },
                ]}
              />
            ) : (
              <span />
            )}
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              label={`Search ${r.title.toLowerCase()}`}
              className="mb-2 w-full sm:w-64"
            />
          </div>
          {list.error ? (
            <div className="p-5">
              <ErrorNote error={list.error} />
            </div>
          ) : (
            <DataTable
              caption={r.title}
              columns={columns}
              rows={rows}
              rowKey={(row) => String(row.id ?? row[r.codeField])}
              loading={list.isPending}
              emptyTitle={search ? 'No matches' : `No ${r.title.toLowerCase()} yet`}
              emptyDescription={
                canManage && r.create && !search ? 'Use “New” to add the first one.' : undefined
              }
              footer={
                r.paged && list.data ? (
                  <Pagination
                    page={page}
                    pageSize={PAGE_SIZE}
                    total={list.data.total}
                    onPageChange={setPage}
                  />
                ) : undefined
              }
            />
          )}
        </Card>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title={`New · ${r.title}`} size="lg">
        {creating && r.create ? (
          <MasterForm r={r} schema={r.create} onDone={() => setCreating(false)} />
        ) : null}
      </Dialog>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(undefined)}
        title={editing ? `Edit ${display(editing[r.codeField])}` : 'Edit'}
        description="Saving checks that nobody else changed this record meanwhile."
        size="lg"
      >
        {editing && r.update ? (
          <MasterForm r={r} schema={r.update} row={editing} onDone={() => setEditing(undefined)} />
        ) : null}
      </Dialog>
      <Dialog
        open={!!lifecycle}
        onClose={() => setLifecycle(undefined)}
        title={
          lifecycle
            ? `${lifecycle.action === 'activate' ? 'Activate' : 'Deactivate'} ${display(lifecycle.row[r.codeField])}`
            : ''
        }
        description={
          lifecycle?.action === 'deactivate'
            ? 'Inactive records stay on existing documents but cannot be chosen for new ones.'
            : 'The record can be chosen again.'
        }
      >
        {lifecycle ? (
          <LifecycleForm
            r={r}
            row={lifecycle.row}
            action={lifecycle.action}
            onDone={() => setLifecycle(undefined)}
          />
        ) : null}
      </Dialog>
    </div>
  );
}

function FieldInput({
  r,
  f,
  value,
  error,
  onChange,
}: {
  r: MasterResource;
  f: ContractField;
  value: string | boolean;
  error?: string;
  onChange: (v: string | boolean) => void;
}) {
  const { principal } = useSession();
  const checkId = useId();
  const label = humanize(f.name);
  const spec = r.lookups?.[f.name];
  const lookupDef = spec ? masterResource(spec.resource) : undefined;
  const lookup = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && (!lookupDef || hasPermission(principal, lookupDef.view)),
  );
  const choices = r.choices?.[f.name];
  if (f.kind === 'boolean') {
    return (
      <label htmlFor={checkId} className="flex items-center gap-2 self-end pb-2 text-body-s">
        <input
          id={checkId}
          type="checkbox"
          className="size-4"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
    );
  }
  const str = typeof value === 'string' ? value : '';
  if (choices) {
    return (
      <SelectField
        label={label}
        required={f.mustFill}
        error={error}
        placeholder={f.mustFill ? 'Choose…' : 'None'}
        options={choices.map((c) => ({ value: c, label: c }))}
        value={str}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (spec && lookup.data) {
    const opts = lookup.data.options
      .filter((o) => !o.inactive || o.value === str)
      .map((o) => ({ value: o.value, label: o.inactive ? `${o.label} (inactive)` : o.label }));
    if (str && !opts.some((o) => o.value === str))
      opts.push({ value: str, label: 'Current value (not in list)' });
    return (
      <SelectField
        label={label}
        required={f.mustFill}
        error={error}
        placeholder={f.mustFill ? 'Choose…' : 'None'}
        options={opts}
        hint={lookup.data.truncated ? 'Showing the first 100 records.' : undefined}
        value={str}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (f.kind === 'json' || f.name.endsWith('Json')) {
    return (
      <TextareaField
        label={label}
        required={f.mustFill}
        error={error}
        hint="JSON"
        value={str}
        onChange={(e) => onChange(e.target.value)}
        className="sm:col-span-2"
      />
    );
  }
  const type =
    f.kind === 'date'
      ? 'date'
      : f.kind === 'datetime'
        ? 'datetime-local'
        : f.name.toLowerCase().includes('email')
          ? 'email'
          : 'text';
  return (
    <TextField
      label={label}
      required={f.mustFill}
      error={error}
      type={type}
      inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'integer' ? 'numeric' : undefined}
      hint={spec && lookup.isError ? 'List unavailable — enter the value.' : undefined}
      value={str}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function MasterForm({
  r,
  schema,
  row,
  onDone,
}: {
  r: MasterResource;
  schema: string;
  row?: MasterRow;
  onDone: () => void;
}) {
  const fields = contractFields(schema).filter((f) => f.name !== 'concurrencyStamp');
  const visible = fields.filter((f) => !r.hidden?.includes(f.name));
  const create = useCreateMaster(r);
  const update = useUpdateMaster(r);
  const m = row ? update : create;
  const toast = useToast();
  const [v, setV] = useState<FormValues>(() => initialValues(fields, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = isProblemDetailsError(m.error) ? m.error.problem.errors : undefined;
  const fieldError = (name: string) =>
    errors[name] ?? server?.[name]?.[0] ?? server?.[name.charAt(0).toUpperCase() + name.slice(1)]?.[0];
  const conflict = !!row && isConflict(update.error);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        const errs = validate(visible, v);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const label = display(row?.[r.codeField] ?? v[r.codeField]);
        if (row) {
          const body = toRequestBody(fields, v, { concurrencyStamp: row.concurrencyStamp });
          update.mutate(
            { id: String(row.id), body },
            {
              onSuccess: () => {
                toast({ title: `${label} saved` });
                onDone();
              },
            },
          );
        } else {
          create.mutate(toRequestBody(fields, v), {
            onSuccess: () => {
              toast({ title: `${label} created` });
              onDone();
            },
          });
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {visible.map((f) => (
          <FieldInput
            key={f.name}
            r={r}
            f={f}
            value={v[f.name] ?? ''}
            error={fieldError(f.name)}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      {conflict ? <ConflictNote /> : m.error ? <ErrorNote error={m.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={m.isPending} disabled={conflict}>
          {row ? 'Save changes' : 'Create'}
        </Button>
      </div>
    </form>
  );
}

function LifecycleForm({
  r,
  row,
  action,
  onDone,
}: {
  r: MasterResource;
  row: MasterRow;
  action: 'activate' | 'deactivate';
  onDone: () => void;
}) {
  const m = useMasterLifecycle(r, action);
  const toast = useToast();
  const [reason, setReason] = useState('');
  const conflict = isConflict(m.error);
  const verb = action === 'activate' ? 'Activate' : 'Deactivate';
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        m.mutate(
          {
            id: String(row.id),
            concurrencyStamp: String(row.concurrencyStamp),
            reason: reason.trim() || null,
          },
          {
            onSuccess: () => {
              toast({ title: `${display(row[r.codeField])} ${action}d` });
              onDone();
            },
          },
        );
      }}
    >
      <TextField label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      {conflict ? <ConflictNote /> : m.error ? <ErrorNote error={m.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={m.isPending} disabled={conflict}>
          {verb}
        </Button>
      </div>
    </form>
  );
}

/** Index of every connected master, grouped, filtered to what the user may view. */
export function MasterIndex() {
  const { principal } = useSession();
  const groups = new Map<string, MasterResource[]>();
  for (const r of MASTER_LIST) {
    if (!hasPermission(principal, r.view)) continue;
    groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  }
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-title-s font-semibold">Masters</h2>
      {groups.size === 0 ? (
        <StatusMessage kind="denied" title="You do not have access to any master" />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[...groups].map(([g, rs]) => (
            <div key={g}>
              <h3 className="mb-2 text-caption font-semibold uppercase tracking-wide text-fg-muted">{g}</h3>
              <ul className="space-y-1 text-body-s">
                {rs.map((r) => (
                  <li key={r.key}>
                    <Link
                      to="/data/$resource"
                      params={{ resource: r.key }}
                      className="text-brand hover:underline"
                    >
                      {r.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
