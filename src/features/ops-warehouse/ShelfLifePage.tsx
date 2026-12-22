import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { CheckRow } from './WhForms';
import { useItems, useStockCan, type ShelfLifeSetting } from './stock-api';
import { CUSTOMER, WH, useWhGet, useWhWrite, withQuery } from './wh-api';

const PATH = `${WH}/masters/shelf-life-settings`;

/** Minimum shelf life a rule asks for, as typed; returns a message or the numbers to send. */
export function shelfRuleValues(rec: string, rel: string) {
  const n = (v: string) => (v.trim() === '' ? null : Number(v));
  const a = n(rec);
  const b = n(rel);
  if ([a, b].some((v) => v != null && !(Number.isInteger(v) && v >= 0)))
    return { problem: 'Enter whole days, zero or more.' } as const;
  if (a == null && b == null)
    return { problem: 'Enter the days needed at receipt, at release or both.' } as const;
  return { atReceipt: a, atRelease: b } as const;
}

/**
 * Shelf-life rules (BE-175): GET/PUT /masters/shelf-life-settings. A rule for a customer (or one of
 * its items) sets the minimum shelf life left at receipt and at release; the server applies only
 * approved rules, and releases pick the earliest expiry first (FEFO).
 */
export function ShelfLifePage() {
  const can = useStockCan();
  const [customerId, setCustomerId] = useState('');
  const [editing, setEditing] = useState<ShelfLifeSetting | 'new'>();
  const customers = useNames(CUSTOMER);
  const items = useItems(customerId, can.view);
  const q = useWhGet<ShelfLifeSetting[]>(withQuery(PATH, { customerId: customerId || undefined }), can.stock);
  const skus = Object.fromEntries((items.data ?? []).map((p) => [p.id, p.customerSku]));
  if (!can.stock)
    return (
      <div>
        <PageHeader title="Shelf-life rules" />
        <StatusMessage kind="denied" title="You do not have permission to view shelf-life rules" />
      </div>
    );
  return (
    <ListPage
      title="Shelf-life rules"
      description="Minimum shelf life a customer's goods must have left when received and when released. Releases take the earliest expiry first."
      crumbs={[
        { label: 'Warehouse', to: '/ops/warehouse' },
        { label: 'Items', to: '/ops/warehouse/items' },
        { label: 'Shelf-life rules' },
      ]}
      newLabel="New rule"
      onNew={can.shelfManage ? () => setEditing('new') : undefined}
      filterCount={customerId ? 1 : 0}
      onClearFilters={() => setCustomerId('')}
      filters={
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={customerId}
          onChange={setCustomerId}
          allLabel="All customers"
        />
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Shelf-life rules"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        onRowClick={can.shelfManage ? setEditing : undefined}
        rowLabel={(r) => `Edit rule for ${customers[r.customerId] ?? 'customer'}`}
        emptyTitle="No shelf-life rules"
        emptyDescription="Without a rule, only the shelf-life days on each item apply."
        columns={[
          { key: 'c', header: 'Customer', cell: (r) => customers[r.customerId] ?? '—' },
          {
            key: 'p',
            header: 'Item',
            cell: (r) => (r.productId ? (skus[r.productId] ?? 'One item') : 'All items'),
          },
          {
            key: 'a',
            header: 'Days left at receipt',
            align: 'right',
            cell: (r) => d(r.minRemainingShelfLifeDaysAtReceipt),
          },
          {
            key: 'b',
            header: 'Days left at release',
            align: 'right',
            cell: (r) => d(r.minRemainingShelfLifeDaysAtRelease),
          },
          {
            key: 's',
            header: 'Status',
            cell: (r) =>
              !r.isActive ? (
                <Badge tone="neutral">Inactive</Badge>
              ) : r.isApproved ? (
                <Badge tone="success">Approved</Badge>
              ) : (
                <Badge tone="warning">Waiting for approval</Badge>
              ),
          },
          { key: 'at', header: 'Approved', hideOnMobile: true, cell: (r) => dt(r.approvedAtUtc) },
        ]}
      />
      {!can.shelfManage ? (
        <p className="px-5 py-3 text-caption text-fg-muted">
          Changing shelf-life rules needs the warehouse master-data permission.
        </p>
      ) : null}
      {editing ? (
        <RuleDialog
          rule={editing === 'new' ? undefined : editing}
          customerId={customerId}
          canApprove={can.shelfApprove}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </ListPage>
  );
}

function RuleDialog({
  rule,
  customerId,
  canApprove,
  onClose,
}: {
  rule?: ShelfLifeSetting;
  customerId: string;
  canApprove: boolean;
  onClose: () => void;
}) {
  const write = useWhWrite();
  const toast = useToast();
  const [cust, setCust] = useState(rule?.customerId ?? customerId);
  const [productId, setProductId] = useState(rule?.productId ?? '');
  const [rec, setRec] = useState(rule?.minRemainingShelfLifeDaysAtReceipt?.toString() ?? '');
  const [rel, setRel] = useState(rule?.minRemainingShelfLifeDaysAtRelease?.toString() ?? '');
  const [approve, setApprove] = useState(canApprove);
  const [problem, setProblem] = useState<string>();
  const items = useItems(cust, !!cust);
  const submit = () => {
    setProblem(undefined);
    if (!cust) return setProblem('Choose the customer.');
    const v = shelfRuleValues(rec, rel);
    if ('problem' in v) return setProblem(v.problem);
    write.mutate(
      {
        method: 'put',
        path: PATH,
        body: {
          customerId: cust,
          productId: productId || null,
          minRemainingShelfLifeDaysAtReceipt: v.atReceipt,
          minRemainingShelfLifeDaysAtRelease: v.atRelease,
          approveImmediately: canApprove && approve,
          concurrencyStamp: rule?.concurrencyStamp ?? null,
        },
      },
      {
        onSuccess: () => {
          toast({
            title: canApprove && approve ? 'Shelf-life rule saved and approved' : 'Shelf-life rule saved',
          });
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onClose={onClose} title={rule ? 'Edit shelf-life rule' : 'New shelf-life rule'}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {rule ? null : (
          <LookupPick label="Customer" spec={CUSTOMER} required value={cust} onChange={setCust} />
        )}
        <PickField
          label="Item"
          searchable
          options={[
            { value: '', label: 'All items of this customer' },
            ...(items.data ?? []).map((p) => ({ value: p.id, label: `${p.customerSku} — ${p.description}` })),
          ]}
          value={productId}
          onChange={setProductId}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Days left at receipt"
            inputMode="numeric"
            value={rec}
            onChange={(e) => setRec(e.target.value)}
          />
          <TextField
            label="Days left at release"
            inputMode="numeric"
            value={rel}
            onChange={(e) => setRel(e.target.value)}
          />
        </div>
        {canApprove ? (
          CheckRow(
            'Approve now',
            approve,
            setApprove,
            'Only approved rules are applied to receipts and releases.',
          )
        ) : (
          <p className="text-caption text-fg-muted">
            The rule is saved for approval; it applies once someone with approval rights approves it.
          </p>
        )}
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div data-form-footer className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Saving…' : 'Save rule'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
