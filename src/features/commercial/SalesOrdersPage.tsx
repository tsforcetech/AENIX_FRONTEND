import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, newIdempotencyKey, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  CUSTOMER,
  comTone,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';
import { EXECUTION_STATUSES, SO, SOURCE_TYPES, SO_STATUSES, type SoListItem } from './so-api';

const PAGE = 25;

export const SoBadge = ({ s }: { s: unknown }) => (s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null);

/** OP006.01 — GET /sales-orders with search and status filters; create direct or from an accepted quotation. */
export function SalesOrdersPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [status, setStatus] = useState('');
  const [execution, setExecution] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const [fromQuote, setFromQuote] = useState(false);
  const allowed = can('sales_order.view');
  const q = useComGet<Paged<SoListItem>>(
    withQuery(SO, {
      search: search.trim(),
      customerId,
      sourceType,
      commercialStatus: status,
      executionStatus: execution,
      page: String(page),
      pageSize: String(PAGE),
    }),
    allowed,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Sales orders" />
        <StatusMessage kind="denied" title="You do not have permission to view sales orders" />
      </div>
    );
  const open = (r: Row | undefined) => {
    if (r?.id) void navigate({ to: '/crm/sales-orders/$id', params: { id: String(r.id) } });
  };
  const reset = (f: (v: string) => void) => (v: string) => {
    setPage(1);
    f(v);
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales orders"
        description="Confirmed customer orders. Jobs are created from them in Operations."
        actions={
          <div className="flex flex-wrap gap-2">
            {can('sales_order.convert') && can('quotation.view') ? (
              <Button variant="secondary" onClick={() => setFromQuote(true)}>
                From quotation
              </Button>
            ) : null}
            {can('sales_order.manage') ? (
              <Button
                icon={<Plus aria-hidden="true" />}
                onClick={() =>
                  setAction({
                    title: 'New sales order',
                    description:
                      'A direct order without a quotation. Add and price the lines on the next screen.',
                    schema: 'CreateDirectSalesOrderRequest',
                    include: [
                      'orderNumber',
                      'orderDate',
                      'customerId',
                      'currency',
                      'customerPoRef',
                      'customerExternalRef',
                      'expectedServiceDate',
                      'originLocation',
                      'destinationLocation',
                      'notes',
                    ],
                    required: ['orderNumber', 'customerId', 'currency'],
                    initial: { orderDate: today(), currency: 'AED' },
                    lookups: { customerId: CUSTOMER, currency: CURRENCY },
                    extra: {
                      customerContactId: null,
                      customerAddressId: null,
                      contractId: null,
                      projectId: null,
                      divisionId: null,
                      ownerUserId: null,
                      commercialTermsId: null,
                      paymentTermsId: null,
                      billingProfileId: null,
                      executionMethodCode: null,
                      transportMode: null,
                      lines: [],
                    },
                    path: SO,
                    submitLabel: 'Create',
                    done: 'Sales order created',
                    onDone: open,
                  })
                }
              >
                New sales order
              </Button>
            ) : null}
          </div>
        }
      />
      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <TextField
              label="Search"
              placeholder="Order, customer PO, customer…"
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
            />
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={customerId}
              onChange={reset(setCustomerId)}
              allLabel="All customers"
            />
            <PickField
              label="Source"
              options={[{ value: '', label: 'All' }, ...SOURCE_TYPES.map((s) => ({ value: s, label: s }))]}
              value={sourceType}
              onChange={reset(setSourceType)}
            />
            <PickField
              label="Status"
              options={[{ value: '', label: 'All' }, ...SO_STATUSES.map((s) => ({ value: s, label: s }))]}
              value={status}
              onChange={reset(setStatus)}
            />
            <PickField
              label="Execution"
              options={[
                { value: '', label: 'All' },
                ...EXECUTION_STATUSES.map((s) => ({ value: s, label: words(s) })),
              ]}
              value={execution}
              onChange={reset(setExecution)}
            />
          </div>
        </CardBody>
      </Card>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Sales orders"
        rows={q.data?.items ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle="No sales orders"
        columns={[
          {
            key: 'n',
            header: 'Order',
            cell: (r) => (
              <div>
                <Link
                  to="/crm/sales-orders/$id"
                  params={{ id: r.id }}
                  className="font-medium text-link"
                  aria-label={`Open ${r.orderNumber}`}
                >
                  {r.orderNumber}
                </Link>
                <span className="block text-caption text-fg-muted">
                  {r.sourceType === 'Quotation'
                    ? `From ${d(r.quotationNumber)}`
                    : r.sourceType === 'Contract'
                      ? `Contract ${d(r.contractNumber)}`
                      : 'Direct'}
                </span>
              </div>
            ),
          },
          { key: 'c', header: 'Customer', cell: (r) => r.customerName ?? r.customerCode ?? '—' },
          { key: 'd', header: 'Date', hideOnMobile: true, cell: (r) => r.orderDate },
          {
            key: 'sc',
            header: 'Services',
            hideOnMobile: true,
            cell: (r) => (r.serviceCategories ?? []).map(words).join(', ') || '—',
          },
          { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.commercialAmount, r.currency) },
          { key: 's', header: 'Status', cell: (r) => <SoBadge s={r.commercialStatus} /> },
          {
            key: 'x',
            header: 'Execution',
            hideOnMobile: true,
            cell: (r) => <SoBadge s={r.executionStatus} />,
          },
        ]}
        footer={
          q.data ? (
            <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      {fromQuote ? <FromQuotationDialog onClose={() => setFromQuote(false)} onDone={open} /> : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

/**
 * POST /sales-orders/from-quotation (SOE:144-165): an accepted quotation, with the quantity still
 * convertible per line (GET /sales-orders/quotation-availability/{quotationId}).
 */
function FromQuotationDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (r: Row | undefined) => void;
}) {
  const write = useComWrite();
  const toast = useToast();
  const quotes = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { status: 'Accepted', page: '1', pageSize: '100' }),
  );
  const [quotationId, setQuotationId] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [po, setPo] = useState('');
  const [serviceDate, setServiceDate] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const avail = useComGet<Row[]>(
    `${SO}/quotation-availability/${encodeURIComponent(quotationId)}`,
    !!quotationId,
  );
  const quote = quotes.data?.items.find((x) => x.id === quotationId);
  const lines = avail.data ?? [];
  const lineName = (lid: unknown) => quote?.lines.find((l) => l.id === lid)?.description ?? 'Line';
  return (
    <Dialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="Sales order from a quotation"
      description="Only accepted quotations can be ordered. Leave quantities as they are to order everything left."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!quotationId) return setProblem('Choose the quotation.');
          if (!orderNumber.trim()) return setProblem('Enter the order number.');
          const allocations = lines
            .filter((l) => qty[String(l.quotationLineId)] !== undefined)
            .map((l) => ({
              quotationLineId: l.quotationLineId,
              quantityToConvert: Number(qty[String(l.quotationLineId)]),
            }));
          for (const a of allocations) {
            const l = lines.find((x) => x.quotationLineId === a.quotationLineId)!;
            if (!(a.quantityToConvert >= 0) || a.quantityToConvert > Number(l.remainingConvertibleQuantity))
              return setProblem(
                `${lineName(a.quotationLineId)}: order between 0 and ${String(l.remainingConvertibleQuantity)}.`,
              );
          }
          write.mutate(
            {
              method: 'post',
              path: `${SO}/from-quotation`,
              body: {
                quotationId,
                orderNumber: orderNumber.trim(),
                orderDate: today(),
                projectId: null,
                customerPoRef: po.trim() || null,
                customerExternalRef: null,
                expectedServiceDate: serviceDate || null,
                notes: null,
                idempotencyKey: key,
                lineAllocations: allocations.length ? allocations : null,
              },
            },
            {
              onSuccess: (r) => {
                toast({ title: 'Sales order created' });
                onClose();
                onDone(r);
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <PickField
            searchable
            label="Accepted quotation"
            required
            placeholder={quotes.isPending ? 'Loading…' : 'Type to search…'}
            options={(quotes.data?.items ?? []).map((x) => ({
              value: x.id,
              label: `${x.quotationNumber} · ${x.customerName ?? x.customerCode ?? ''} · ${money(x.subtotalAmount, x.currency)}`,
            }))}
            value={quotationId}
            onChange={(v) => {
              setQuotationId(v);
              setQty({});
            }}
          />
          <TextField
            label="Order number"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
          />
          <TextField label="Customer PO" value={po} onChange={(e) => setPo(e.target.value)} />
          <TextField
            label="Service date"
            type="date"
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
          />
        </div>
        {quotes.error ? <ErrorNote error={quotes.error} /> : null}
        {quotationId ? (
          <DataTable
            caption="Quantities to order"
            rows={lines}
            loading={avail.isPending}
            rowKey={(l) => String(l.quotationLineId)}
            emptyTitle="Nothing left to order on this quotation"
            columns={[
              { key: 'l', header: 'Line', cell: (l) => lineName(l.quotationLineId) },
              {
                key: 'r',
                header: 'Left to order',
                cell: (l) =>
                  `${String(l.remainingConvertibleQuantity)} of ${String(l.originalQuantity)} ${String(l.unitOfMeasure)}`,
              },
              {
                key: 'q',
                header: 'Order now',
                cell: (l) => (
                  <input
                    aria-label={`Order now ${lineName(l.quotationLineId)}`}
                    className="h-9 w-24 rounded-lg border border-border bg-surface px-2"
                    inputMode="decimal"
                    value={qty[String(l.quotationLineId)] ?? String(l.remainingConvertibleQuantity)}
                    onChange={(e) => setQty((x) => ({ ...x, [String(l.quotationLineId)]: e.target.value }))}
                  />
                ),
              },
            ]}
          />
        ) : null}
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? 'Creating…' : 'Create sales order'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
