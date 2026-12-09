import { Link, useParams } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { humanize } from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SearchInput } from '@/shared/ui/SearchInput';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import {
  filterRows,
  isActiveRow,
  PAGE_SIZE,
  useMasterList,
  type MasterRow,
  type StatusFilter,
} from './master-api';
import { ErrorNote, LifecycleForm, LookupCell, MasterForm, display, lookupLabel } from './master-ui';
import { PackageForm, RecordDetail } from './record-detail';
import { MASTER_RESOURCES as MASTER_LIST, masterResource, type MasterResource } from './registry';

/** "Branches" → "branch", "Countries" → "country", "Units of measure" → "unit of measure". */
export function singular(title: string): string {
  const t = title.toLowerCase().split(' / ')[0]!;
  const words = t.split(' ');
  // "Units of measure", "Chart of accounts": the noun before "of" carries the plural.
  const at = words.indexOf('of') > 0 && !t.startsWith('chart') ? words.indexOf('of') - 1 : words.length - 1;
  const w = words[at]!;
  words[at] = /ies$/.test(w)
    ? w.replace(/ies$/, 'y')
    : /(ch|sh|x|ss)es$/.test(w)
      ? w.replace(/es$/, '')
      : /[^s]s$/.test(w)
        ? w.slice(0, -1)
        : w;
  return words.join(' ').replace(/\b(vat|uom|gl)\b/g, (m) => m.toUpperCase());
}

/** Numeric/amount columns are right-aligned so figures line up. */
const NUMERIC_COLUMN =
  /(price|amount|limit|rate|percent|percentage|factor|days|count|precision|minutes|months|order|quantity|balance)$/i;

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
  const [opened, setOpened] = useState<MasterRow>();
  const [lifecycle, setLifecycle] = useState<{ row: MasterRow; action: 'activate' | 'deactivate' }>();

  const rows = list.data
    ? r.paged
      ? list.data.rows
      : filterRows(r, list.data.rows, { search, status })
    : undefined;
  // Edits that would overwrite fields the server masks for this user are blocked (API-ISS-009).
  const costBlocked = !!r.costFields && !hasPermission(principal, r.costFields.permission);
  const canEdit = canManage && !!r.update && !costBlocked;
  const lifecycleFor = (row: MasterRow): 'activate' | 'deactivate' | null => {
    if (!canManage || !row.id || !row.concurrencyStamp) return null;
    const active = isActiveRow(r, row);
    if (active && r.deactivate) return 'deactivate';
    if (!active && r.activate) return 'activate';
    return null;
  };

  const one = singular(r.title);
  const extra = (r.columns ?? []).map<Column<MasterRow>>((c) => ({
    key: c,
    header: r.lookups?.[c] ? lookupLabel(c) : humanize(c),
    hideOnMobile: true,
    align: !r.lookups?.[c] && NUMERIC_COLUMN.test(c) && !/type$/i.test(c) ? 'right' : undefined,
    cell: (row) => (r.lookups?.[c] ? <LookupCell r={r} field={c} value={row[c]} /> : display(row[c])),
  }));
  // A click on the row opens the record (detail view, or the edit form).
  const openRow = r.detail
    ? (row: MasterRow) => row.id && setOpened(row)
    : canEdit
      ? (row: MasterRow) => row.id && setEditing(row)
      : undefined;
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
    ...(r.detail || canEdit || (canManage && (r.deactivate || r.activate))
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            cell: (row: MasterRow) => {
              const label = display(row[r.codeField]);
              const act = lifecycleFor(row);
              return (
                <div className="flex justify-end gap-2">
                  {r.detail && row.id ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Open ${label}`}
                      onClick={() => setOpened(row)}
                    >
                      Open
                    </Button>
                  ) : null}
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
        description={`${r.group} master data.${r.create ? '' : ' View only — new records are not added on this screen.'}`}
        actions={
          canManage && r.create ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
              New
            </Button>
          ) : null
        }
      />
      {canView && canManage && costBlocked && r.update ? (
        <div className="mb-4">
          <StatusMessage
            kind="empty"
            title="Editing is limited for your account"
            description="Cost fields are hidden from you, and saving an edit would clear them on the server. Ask a user with cost rights to edit these records."
          />
        </div>
      ) : null}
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
              placeholder="Search by code or name…"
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
              onRowClick={openRow ? (row) => void openRow(row) : undefined}
              emptyTitle={
                search
                  ? `No ${r.title.toLowerCase()} match “${search}”`
                  : status === 'inactive'
                    ? `No inactive ${r.title.toLowerCase()}`
                    : `No ${r.title.toLowerCase()} yet`
              }
              emptyDescription={
                search
                  ? 'Check the spelling, or search by code.'
                  : canManage && r.create && status !== 'inactive'
                    ? `Add the first ${one} to use it on documents.`
                    : undefined
              }
              emptyAction={
                canManage && r.create && !search && status !== 'inactive' ? (
                  <Button size="sm" icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
                    Add {one}
                  </Button>
                ) : undefined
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
      <Dialog open={creating} onClose={() => setCreating(false)} title={`New ${one}`} size="lg">
        {creating && r.create ? (
          r.detail === 'package' ? (
            <PackageForm onDone={() => setCreating(false)} />
          ) : (
            <MasterForm r={r} schema={r.create} onDone={() => setCreating(false)} />
          )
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
        open={!!opened}
        onClose={() => setOpened(undefined)}
        title={opened ? `${display(opened[r.codeField])} · ${display(opened[r.nameField])}` : ''}
        size="lg"
      >
        {opened ? <RecordDetail r={r} row={opened} canEdit={canEdit} /> : null}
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
