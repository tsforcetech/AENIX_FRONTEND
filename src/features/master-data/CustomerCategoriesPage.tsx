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
  toCreateRequest,
  useCreateCustomerCategory,
  useCustomerCategories,
  useDeactivateCustomerCategory,
  usePaymentTermsLookup,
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
  const list = useCustomerCategories();
  const terms = usePaymentTermsLookup(canSeeTerms);
  const [tab, setTab] = useState<'active' | 'inactive' | 'all'>('active');
  const [creating, setCreating] = useState(false);
  const [deactivating, setDeactivating] = useState<PartyCategoryMaster>();

  const rows = (list.data ?? []).filter((r) =>
    tab === 'all' ? true : tab === 'active' ? r.isActive : !r.isActive,
  );
  const termName = (id: string | null) =>
    id ? (terms.data?.find((t) => t.id === id)?.name ?? 'Payment terms record') : '—';

  const columns: Column<PartyCategoryMaster>[] = [
    { key: 'code', header: 'Code', cell: (r) => <span className="font-mono text-[13px]">{r.code}</span> },
    { key: 'name', header: 'Name', cell: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'svc',
      header: 'Service classification',
      hideOnMobile: true,
      cell: (r) => r.serviceClassification ?? '—',
    },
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
            cell: (r: PartyCategoryMaster) =>
              r.isActive ? (
                <Button size="sm" variant="secondary" onClick={() => setDeactivating(r)}>
                  Deactivate
                </Button>
              ) : null,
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
                { value: 'active', label: 'Active', count: list.data?.filter((r) => r.isActive).length },
                { value: 'inactive', label: 'Inactive', count: list.data?.filter((r) => !r.isActive).length },
                { value: 'all', label: 'All', count: list.data?.length },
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
              rows={list.data ? rows : undefined}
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
        {creating ? (
          <CreateForm
            terms={canSeeTerms ? (terms.data ?? []).filter((t) => t.isActive) : undefined}
            onDone={() => setCreating(false)}
          />
        ) : null}
      </Dialog>
      <Dialog
        open={!!deactivating}
        onClose={() => setDeactivating(undefined)}
        title={deactivating ? `Deactivate ${deactivating.code}` : 'Deactivate'}
        description="Inactive categories stay on existing customers but cannot be chosen for new ones. There is no re-activate action on the server yet."
      >
        {deactivating ? (
          <DeactivateForm row={deactivating} onDone={() => setDeactivating(undefined)} />
        ) : null}
      </Dialog>
    </div>
  );
}

function CreateForm({
  terms,
  onDone,
}: {
  terms: { id: string; code: string; name: string }[] | undefined;
  onDone: () => void;
}) {
  const create = useCreateCustomerCategory();
  const toast = useToast();
  const [f, setF] = useState({
    code: '',
    name: '',
    serviceClassification: '',
    defaultPaymentTermsId: '',
    postingProfileCode: '',
    documentPolicyCode: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const serverErrors = isProblemDetailsError(create.error) ? create.error.problem.errors : undefined;
  const fieldError = (k: string, label: string) =>
    errors[k] ?? serverErrors?.[label]?.[0] ?? serverErrors?.[k]?.[0];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (create.isPending) return; // no duplicate submits
        const errs: Record<string, string> = {};
        if (!f.code.trim()) errs.code = 'Enter a code';
        if (!f.name.trim()) errs.name = 'Enter a name';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        create.mutate(toCreateRequest(f), {
          onSuccess: (r) => {
            toast({ title: `${r?.code ?? f.code.toUpperCase()} created` });
            onDone();
          },
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Code"
          required
          value={f.code}
          error={fieldError('code', 'Code')}
          onChange={set('code')}
        />
        <TextField
          label="Name"
          required
          value={f.name}
          error={fieldError('name', 'Name')}
          onChange={set('name')}
        />
        <TextField
          label="Service classification"
          value={f.serviceClassification}
          onChange={set('serviceClassification')}
        />
        {terms ? (
          <SelectField
            label="Default payment terms"
            placeholder="None"
            options={terms.map((t) => ({ value: t.id, label: `${t.code} · ${t.name}` }))}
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
      {create.error ? <ErrorNote error={create.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={create.isPending}>
          Create category
        </Button>
      </div>
    </form>
  );
}

function DeactivateForm({ row, onDone }: { row: PartyCategoryMaster; onDone: () => void }) {
  const deactivate = useDeactivateCustomerCategory();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const conflict = isProblemDetailsError(deactivate.error) && deactivate.error.status === 409;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (deactivate.isPending) return;
        deactivate.mutate(
          { id: row.id, concurrencyStamp: row.concurrencyStamp, reason: reason.trim() || null },
          {
            onSuccess: () => {
              toast({ title: `${row.code} deactivated` });
              onDone();
            },
          },
        );
      }}
    >
      <TextField label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      {conflict ? (
        <StatusMessage
          kind="error"
          title="This category was changed by someone else"
          description="The list has been reloaded. Close this dialog, check the latest version and try again."
        />
      ) : deactivate.error ? (
        <ErrorNote error={deactivate.error} />
      ) : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={deactivate.isPending} disabled={conflict}>
          Deactivate
        </Button>
      </div>
    </form>
  );
}
