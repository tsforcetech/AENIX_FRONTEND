import { Plus } from 'lucide-react';
import { useState } from 'react';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { StatusBadge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { useToast } from '@/shared/ui/Toast';
import {
  formFromRow,
  toCreateRequest,
  toUpdateRequest,
  useActivateCustomerCategory,
  useCreateCustomerCategory,
  useCustomerCategories,
  useDeactivateCustomerCategory,
  usePaymentTermsLookup,
  useUpdateCustomerCategory,
  type ActiveFilter,
  type CategoryForm,
  type PartyCategoryMaster,
} from './customer-categories-api';

const VIEW = 'master.reference.view';
const MANAGE = 'master.reference.manage';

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

/** M012 Customer categories — live API screen (FE-INT-01 first master slice). */
export function CustomerCategoriesPage() {
  const { principal } = useSession();
  const canManage = hasPermission(principal, MANAGE);
  const canSeeTerms = hasPermission(principal, 'commercial.config.view');
  const [tab, setTab] = useState<ActiveFilter>('active');
  const list = useCustomerCategories(tab);
  const terms = usePaymentTermsLookup(canSeeTerms);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PartyCategoryMaster>();
  const [lifecycle, setLifecycle] = useState<{
    row: PartyCategoryMaster;
    action: 'activate' | 'deactivate';
  }>();
  const activeTerms = canSeeTerms ? (terms.data ?? []).filter((t) => t.isActive) : undefined;
  const termName = (id: string | null) =>
    id ? (terms.data?.find((t) => t.id === id)?.name ?? 'Payment terms record') : '—';

  const columns: Column<PartyCategoryMaster>[] = [
    { key: 'code', header: 'Code', cell: (r) => <span className="font-mono text-[13px]">{r.code}</span> },
    { key: 'name', header: 'Name', cell: (r) => <span className="font-medium">{r.name}</span> },
    ...(canSeeTerms
      ? [
          {
            key: 'terms',
            header: 'Default payment terms',
            hideOnMobile: true,
            cell: (r: PartyCategoryMaster) => termName(r.defaultPaymentTermsId),
          },
        ]
      : []),
    {
      key: 'posting',
      header: 'Posting profile',
      hideOnMobile: true,
      cell: (r) => r.postingProfileCode ?? '—',
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge status={r.isActive ? 'Active' : 'Inactive'} />,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">Actions</span>,
            cell: (r: PartyCategoryMaster) => (
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Edit ${r.code}`}
                  onClick={() => setEditing(r)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`${r.isActive ? 'Deactivate' : 'Activate'} ${r.code}`}
                  onClick={() => setLifecycle({ row: r, action: r.isActive ? 'deactivate' : 'activate' })}
                >
                  {r.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title="Customer categories"
        description="M012 · Groups customers for default payment terms, price list and posting profile. Connected to the AENIX server."
        actions={
          canManage ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
              New category
            </Button>
          ) : null
        }
      />
      {!hasPermission(principal, VIEW) ? (
        <StatusMessage kind="denied" title="You do not have permission to view customer categories" />
      ) : (
        <Card>
          <div className="px-5 pt-3">
            <Tabs
              label="Status"
              value={tab}
              onChange={(v) => setTab(v as typeof tab)}
              items={[
                { value: 'active', label: 'Active', count: tab === 'active' ? list.data?.length : undefined },
                {
                  value: 'inactive',
                  label: 'Inactive',
                  count: tab === 'inactive' ? list.data?.length : undefined,
                },
                { value: 'all', label: 'All', count: tab === 'all' ? list.data?.length : undefined },
              ]}
            />
          </div>
          {list.error ? (
            <div className="p-5">
              <ErrorNote error={list.error} />
            </div>
          ) : (
            <DataTable
              caption="Customer categories"
              columns={columns}
              rows={list.data}
              rowKey={(r) => r.id}
              loading={list.isPending}
              emptyTitle={tab === 'inactive' ? 'No inactive categories' : 'No customer categories yet'}
              emptyDescription={
                canManage && tab !== 'inactive' ? 'Use “New category” to add the first one.' : undefined
              }
            />
          )}
        </Card>
      )}
      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title="New customer category"
        description="The code is stored in upper case and must be unique."
      >
        {creating ? <CategoryEditor terms={activeTerms} onDone={() => setCreating(false)} /> : null}
      </Dialog>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(undefined)}
        title={editing ? `Edit ${editing.code}` : 'Edit'}
        description="The code cannot be changed. Saving checks that nobody else changed this category meanwhile."
      >
        {editing ? (
          <CategoryEditor row={editing} terms={activeTerms} onDone={() => setEditing(undefined)} />
        ) : null}
      </Dialog>
      <Dialog
        open={!!lifecycle}
        onClose={() => setLifecycle(undefined)}
        title={
          lifecycle
            ? `${lifecycle.action === 'activate' ? 'Activate' : 'Deactivate'} ${lifecycle.row.code}`
            : ''
        }
        description={
          lifecycle?.action === 'activate'
            ? 'The category can be chosen for customers again.'
            : 'Inactive categories stay on existing customers but cannot be chosen for new ones. You can activate it again later.'
        }
      >
        {lifecycle ? (
          <LifecycleForm
            row={lifecycle.row}
            action={lifecycle.action}
            onDone={() => setLifecycle(undefined)}
          />
        ) : null}
      </Dialog>
    </div>
  );
}

function ConflictNote() {
  return (
    <StatusMessage
      kind="error"
      title="This category was changed by someone else"
      description="The list has been reloaded. Close this dialog, open the latest version and apply your change again."
    />
  );
}

const isConflict = (e: unknown) => isProblemDetailsError(e) && e.status === 409;

/** Create (no row) or edit (row) — one form, the server owns validation and uniqueness. */
function CategoryEditor({
  row,
  terms,
  onDone,
}: {
  row?: PartyCategoryMaster;
  terms: { id: string; code: string; name: string }[] | undefined;
  onDone: () => void;
}) {
  const create = useCreateCustomerCategory();
  const update = useUpdateCustomerCategory();
  const m = row ? update : create;
  const toast = useToast();
  const [f, setF] = useState<CategoryForm>(
    row
      ? formFromRow(row)
      : { code: '', name: '', defaultPaymentTermsId: '', postingProfileCode: '', documentPolicyCode: '' },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const serverErrors = isProblemDetailsError(m.error) ? m.error.problem.errors : undefined;
  const fieldError = (k: string, label: string) =>
    errors[k] ?? serverErrors?.[label]?.[0] ?? serverErrors?.[k]?.[0];
  const set = (k: keyof CategoryForm) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));
  // A row's current terms may be inactive; keep it selectable so editing never silently clears it.
  const termOptions = (terms ?? []).map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` }));
  if (row?.defaultPaymentTermsId && !termOptions.some((o) => o.value === row.defaultPaymentTermsId)) {
    termOptions.push({
      value: row.defaultPaymentTermsId,
      label: 'Current payment terms (inactive or hidden)',
    });
  }
  const conflict = row ? isConflict(update.error) : false;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return; // no duplicate submits
        const errs: Record<string, string> = {};
        if (!row && !f.code.trim()) errs.code = 'Enter a code';
        if (!f.name.trim()) errs.name = 'Enter a name';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        if (row) {
          update.mutate(
            { id: row.id, body: toUpdateRequest(row, f) },
            {
              onSuccess: () => {
                toast({ title: `${row.code} saved` });
                onDone();
              },
            },
          );
        } else {
          create.mutate(toCreateRequest(f), {
            onSuccess: (r) => {
              toast({ title: `${r?.code ?? f.code.toUpperCase()} created` });
              onDone();
            },
          });
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {row ? (
          <TextField label="Code" value={row.code} readOnly disabled />
        ) : (
          <TextField
            label="Code"
            required
            value={f.code}
            error={fieldError('code', 'Code')}
            onChange={set('code')}
          />
        )}
        <TextField
          label="Name"
          required
          value={f.name}
          error={fieldError('name', 'Name')}
          onChange={set('name')}
        />
        {terms ? (
          <SelectField
            label="Default payment terms"
            placeholder="None"
            options={termOptions}
            value={f.defaultPaymentTermsId}
            onChange={set('defaultPaymentTermsId')}
          />
        ) : null}
        <TextField
          label="Posting profile code"
          value={f.postingProfileCode}
          onChange={set('postingProfileCode')}
        />
        <TextField
          label="Document policy code"
          value={f.documentPolicyCode}
          onChange={set('documentPolicyCode')}
        />
      </div>
      {conflict ? <ConflictNote /> : m.error ? <ErrorNote error={m.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={m.isPending} disabled={conflict}>
          {row ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </form>
  );
}

function LifecycleForm({
  row,
  action,
  onDone,
}: {
  row: PartyCategoryMaster;
  action: 'activate' | 'deactivate';
  onDone: () => void;
}) {
  const deactivate = useDeactivateCustomerCategory();
  const activate = useActivateCustomerCategory();
  const m = action === 'activate' ? activate : deactivate;
  const verb = action === 'activate' ? 'Activate' : 'Deactivate';
  const toast = useToast();
  const [reason, setReason] = useState('');
  const conflict = isConflict(m.error);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        m.mutate(
          { id: row.id, concurrencyStamp: row.concurrencyStamp, reason: reason.trim() || null },
          {
            onSuccess: () => {
              toast({ title: `${row.code} ${action === 'activate' ? 'activated' : 'deactivated'}` });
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
