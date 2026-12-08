import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { DocRef, Money } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate } from '@/shared/utils/format';
import { ConflictNote, ErrorNote, isConflict, PickField } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  Loadable,
  newIdempotencyKey,
  Section,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { CURRENCY_LOOKUP, VENDOR_LOOKUP } from './PoCreateForm';
import {
  PO_PERM,
  poPath,
  poTone,
  POS,
  statusLabel,
  usePoGet,
  usePoWrite,
  usePurchaseOrders,
  type PurchaseOrder,
} from './po-api';

/**
 * OP008 vendor invoice matching preparation (ProcurementService.LifecycleAndMatching.cs L1444–L1600).
 * A preparation records a supplier invoice; allocations match it to verified PO fulfillment.
 * This is preparation only — posting the purchase invoice, payables and payments stay with
 * FIN-001 (finance rules need accountant sign-off) and are not done here.
 */
const MATCHING = `${POS}/invoice-matching`;
const money = (v: unknown) => (v == null || v === '' ? '—' : <Money amount={v as number | string} />);

export function InvoiceMatchingPage() {
  const { principal } = useSession();
  const allowed = hasPermission(principal, PO_PERM('invoice_match_prepare'));
  const q = usePoGet<Row[]>(MATCHING, allowed);
  const [action, setAction] = useState<ActionSpec>();
  const [open, setOpen] = useState<Row>();
  const [allocating, setAllocating] = useState<Row>();
  const write = usePoWrite();
  if (!allowed)
    return (
      <div>
        <PageHeader title="Vendor invoice matching" />
        <StatusMessage kind="denied" title="You do not have permission to prepare vendor invoice matching" />
      </div>
    );
  const cols: Column<Row>[] = [
    {
      key: 'inv',
      header: 'Supplier invoice',
      cell: (r) => (
        <div>
          <DocRef>{d(r.supplierInvoiceNumber)}</DocRef>
          <p className="mt-1 text-caption text-fg-muted">
            {typeof r.supplierInvoiceDate === 'string' ? formatDate(r.supplierInvoiceDate) : '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (r) => (
        <div className="text-right">
          {money(r.invoiceTotalAmount)}
          <p className="text-caption text-fg-muted">{d(r.currency)}</p>
        </div>
      ),
    },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={poTone(String(r.matchingStatus))}>{statusLabel(d(r.matchingStatus))}</Badge>
          {r.isDuplicateFlagged ? <Badge tone="danger">Possible duplicate</Badge> : null}
        </div>
      ),
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => setOpen(r)}>
            Allocations
          </Button>
          {!r.isDuplicateFlagged ? (
            <Button size="sm" onClick={() => setAllocating(r)}>
              Allocate
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendor invoice matching"
        description="Record supplier invoices and match them to verified purchase-order fulfillment. Posting the purchase invoice and paying it are done in Accounts once finance sign-off is in place."
        actions={
          <Button
            icon={<Plus aria-hidden="true" />}
            onClick={() =>
              setAction({
                title: 'Record supplier invoice',
                description:
                  'A repeated invoice number for the same vendor is flagged as a possible duplicate.',
                schema: 'CreateInvoiceMatchingPreparationRequest',
                exclude: ['idempotencyKey'],
                required: ['vendorId', 'supplierInvoiceNumber', 'supplierInvoiceDate', 'currency'],
                extra: { idempotencyKey: newIdempotencyKey() },
                initial: { currency: 'AED', vatAmount: '0' },
                lookups: { vendorId: VENDOR_LOOKUP, currency: CURRENCY_LOOKUP },
                path: MATCHING,
                submitLabel: 'Record invoice',
                done: 'Supplier invoice recorded for matching',
                check: (b) =>
                  Number(b.invoiceSubtotal) < 0 || Number(b.invoiceTotalAmount) < 0
                    ? 'Invoice amounts cannot be negative'
                    : undefined,
              })
            }
          >
            Record supplier invoice
          </Button>
        }
      />
      <Card>
        <CardBody>
          <Loadable q={q}>
            {(rows) => (
              <DataTable
                caption="Supplier invoices in matching"
                columns={cols}
                rows={rows}
                rowKey={(r) => String(r.id)}
                emptyTitle="No supplier invoices in matching"
              />
            )}
          </Loadable>
        </CardBody>
      </Card>
      {open ? <Allocations prep={open} /> : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <Dialog
        open={!!allocating}
        onClose={() => setAllocating(undefined)}
        title={`Allocate ${d(allocating?.supplierInvoiceNumber)}`}
        size="lg"
      >
        {allocating ? <AllocateForm prep={allocating} onDone={() => setAllocating(undefined)} /> : null}
      </Dialog>
    </div>
  );
}

function Allocations({ prep }: { prep: Row }) {
  const q = usePoGet<Row[]>(`${MATCHING}/${String(prep.id)}/allocations`);
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'When',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.createdAtUtc)}</span>,
    },
    { key: 'qty', header: 'Quantity', align: 'right', cell: (r) => d(r.matchedQuantity) },
    { key: 'rate', header: 'Invoice rate', align: 'right', cell: (r) => money(r.invoiceUnitRate) },
    { key: 'amt', header: 'Matched', align: 'right', cell: (r) => money(r.matchedAmount) },
    { key: 'var', header: 'Variance', align: 'right', cell: (r) => money(r.varianceAmount) },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => <Badge tone={poTone(String(r.allocationStatus))}>{d(r.allocationStatus)}</Badge>,
    },
  ];
  return (
    <Card>
      <CardBody>
        <Section title={`Allocations · ${d(prep.supplierInvoiceNumber)}`}>
          <Loadable q={q}>
            {(rows) => (
              <DataTable
                caption="Allocations"
                columns={cols}
                rows={rows}
                rowKey={(r) => String(r.id)}
                emptyTitle="Nothing allocated yet"
              />
            )}
          </Loadable>
        </Section>
      </CardBody>
    </Card>
  );
}

/**
 * CreateInvoiceMatchingAllocationRequest: the PO must have the invoice's vendor and currency;
 * the server rejects over-allocation of the invoice and over-matching of fulfillment.
 */
function AllocateForm({ prep, onDone }: { prep: Row; onDone: () => void }) {
  const write = usePoWrite();
  const toast = useToast();
  const pos = usePurchaseOrders({
    search: '',
    status: 'Issued',
    page: 1,
    pageSize: 100,
    vendorId: String(prep.vendorId),
    currency: String(prep.currency),
  });
  const [poId, setPoId] = useState('');
  const po = usePoGet<PurchaseOrder>(poPath(poId), !!poId);
  const [lineId, setLineId] = useState('');
  const [fulfillmentId, setFulfillmentId] = useState('');
  const [v, setV] = useState({ matchedQuantity: '', invoiceUnitRate: '', matchedAmount: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lines = po.data?.lines ?? [];
  const fulfillments = (po.data?.fulfillments ?? []).filter(
    (f) => f.purchaseOrderLineId === lineId && f.verificationStatus === 'Verified',
  );
  const setNum = (k: 'matchedQuantity' | 'invoiceUnitRate', val: string) =>
    setV((p) => {
      const next = { ...p, [k]: val };
      const q = Number(next.matchedQuantity);
      const r = Number(next.invoiceUnitRate);
      if (next.matchedQuantity && next.invoiceUnitRate && Number.isFinite(q * r))
        next.matchedAmount = String(Math.round(q * r * 10000) / 10000);
      return next;
    });
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs: Record<string, string> = {};
        if (!poId) errs.po = 'Choose a purchase order';
        if (!lineId) errs.line = 'Choose a line';
        if (!(Number(v.matchedQuantity) > 0)) errs.matchedQuantity = 'Quantity must be more than zero';
        if (v.invoiceUnitRate.trim() === '' || Number(v.invoiceUnitRate) < 0)
          errs.invoiceUnitRate = 'Enter the invoice rate';
        if (v.matchedAmount.trim() === '' || Number(v.matchedAmount) < 0)
          errs.matchedAmount = 'Enter the matched amount';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${MATCHING}/${String(prep.id)}/allocate`,
            body: {
              concurrencyStamp: prep.concurrencyStamp,
              purchaseOrderId: poId,
              purchaseOrderLineId: lineId,
              fulfillmentId: fulfillmentId || null,
              matchedQuantity: v.matchedQuantity.trim(),
              invoiceUnitRate: v.invoiceUnitRate.trim(),
              matchedAmount: v.matchedAmount.trim(),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Allocation saved' });
              onDone();
            },
          },
        );
      }}
    >
      <p className="text-body-s text-fg-muted">
        Invoice total {String(prep.invoiceTotalAmount)} {String(prep.currency)}. Only issued purchase orders
        of the same vendor and currency are listed.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <PickField
          searchable
          label="Purchase order"
          required
          error={errors.po}
          placeholder={pos.isPending ? 'Loading…' : 'Choose…'}
          options={(pos.data?.items ?? []).map((p) => ({ value: p.id, label: p.poNumber }))}
          value={poId}
          onChange={(v) => {
            setPoId(v);
            setLineId('');
            setFulfillmentId('');
          }}
        />
        <SelectField
          label="Line"
          required
          error={errors.line}
          placeholder={!poId ? 'Choose a purchase order first' : po.isPending ? 'Loading…' : 'Choose…'}
          options={lines.map((l) => ({
            value: l.id,
            label: `${l.serviceCode ?? ''} ${l.description}`.trim(),
          }))}
          value={lineId}
          onChange={(e) => {
            const l = lines.find((x) => x.id === e.target.value);
            setLineId(e.target.value);
            setFulfillmentId('');
            if (l?.agreedUnitBuyingCost != null) setNum('invoiceUnitRate', String(l.agreedUnitBuyingCost));
          }}
        />
        <SelectField
          label="Verified fulfillment"
          placeholder="Not linked to one fulfillment"
          options={fulfillments.map((f) => ({
            value: String(f.id),
            label: `${dt(f.completionDateUtc)} · ${d(f.completedQuantity)} ${d(f.unitOfMeasure)}`,
          }))}
          value={fulfillmentId}
          onChange={(e) => setFulfillmentId(e.target.value)}
        />
        <TextField
          label="Matched quantity"
          required
          inputMode="decimal"
          value={v.matchedQuantity}
          error={errors.matchedQuantity}
          onChange={(e) => setNum('matchedQuantity', e.target.value)}
        />
        <TextField
          label="Invoice unit rate"
          required
          inputMode="decimal"
          value={v.invoiceUnitRate}
          error={errors.invoiceUnitRate}
          onChange={(e) => setNum('invoiceUnitRate', e.target.value)}
        />
        <TextField
          label="Matched amount"
          required
          inputMode="decimal"
          value={v.matchedAmount}
          error={errors.matchedAmount}
          onChange={(e) => setV((p) => ({ ...p, matchedAmount: e.target.value }))}
        />
      </div>
      {po.error ? <ErrorNote error={po.error} /> : null}
      {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={write.isPending}>
          Save allocation
        </Button>
      </div>
    </form>
  );
}
