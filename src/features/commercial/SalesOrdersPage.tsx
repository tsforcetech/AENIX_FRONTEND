import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { d, newIdempotencyKey, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CUSTOMER,
  comTone,
  day,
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
import { useBrandedRowPrint } from './branded-print-hook';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE = 25;

export const SoBadge = ({ s }: { s: unknown }) => (s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null);

/** OP006.01 — GET /sales-orders with search and status filters; create direct or from an accepted quotation. */
export function SalesOrdersPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [status, setStatus] = useState('');
  const [execution, setExecution] = useState('');
  const [page, setPage] = useState(1);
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
  // Company-design printout (branded-print.ts); the system layout is on the record's Print menu.
  const printAction = useBrandedRowPrint<SoListItem>('sales-orders', (r) => r.orderNumber);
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
  const create = can('sales_order.manage');
  const convert = can('sales_order.convert') && can('quotation.view');
  const newOrder = () => void navigate({ to: '/crm/sales-orders/new' });
  const party = (r: SoListItem) => r.customerName ?? r.customerCode ?? '—';
  return (
    <>
      <ListPage
        title="Sales orders"
        description="Confirmed customer orders. Jobs are created from them in Operations."
        views={statusViews('Sales orders', SO_STATUSES, (s) => words(s))}
        view={status}
        onView={reset(setStatus)}
        newLabel="New sales order"
        onNew={create ? newOrder : undefined}
        moreItems={
          convert ? [{ label: 'New sales order from a quotation', onSelect: () => setFromQuote(true) }] : []
        }
        search={search}
        onSearch={reset(setSearch)}
        searchPlaceholder="Order, customer PO, customer…"
        filterCount={[customerId, sourceType, execution].filter(Boolean).length}
        onClearFilters={() => {
          setCustomerId('');
          setSourceType('');
          setExecution('');
          setPage(1);
        }}
        filters={
          <>
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={customerId}
              onChange={reset(setCustomerId)}
              allLabel="All customers"
            />
            <PickField
              label="Source"
              options={[
                { value: '', label: 'All' },
                ...SOURCE_TYPES.map((s) => ({ value: s, label: words(s) })),
              ]}
              value={sourceType}
              onChange={reset(setSourceType)}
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
          </>
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Sales orders"
          rows={q.data?.items ?? []}
          loading={q.isPending}
          rowKey={(r) => r.id}
          onRowClick={(r) => open(r)}
          emptyTitle="No sales orders"
          emptyDescription="Create an order directly, or from a quotation the customer accepted."
          columns={[
            {
              key: 'd',
              header: 'Date',
              hideOnMobile: true,
              cell: (r) => <span className="whitespace-nowrap">{day(r.orderDate)}</span>,
            },
            {
              key: 'n',
              header: 'Order',
              cell: (r) => (
                <div>
                  <Link to="/crm/sales-orders/$id" params={{ id: r.id }} className={numberLinkClass}>
                    {r.orderNumber}
                  </Link>
                  <MobileMeta>
                    {party(r)} · {day(r.orderDate)}
                  </MobileMeta>
                </div>
              ),
            },
            {
              key: 'r',
              header: 'Reference',
              hideOnMobile: true,
              cell: (r) =>
                r.sourceType === 'Quotation'
                  ? `Quotation ${d(r.quotationNumber)}`
                  : r.sourceType === 'Contract'
                    ? `Contract ${d(r.contractNumber)}`
                    : 'Direct',
            },
            { key: 'c', header: 'Customer', hideOnMobile: true, cell: party },
            {
              key: 's',
              header: 'Status',
              hideOnMobile: true,
              cell: (r) => <SoBadge s={r.commercialStatus} />,
            },
            {
              key: 'x',
              header: 'Execution',
              hideOnMobile: true,
              cell: (r) => <SoBadge s={r.executionStatus} />,
            },
            {
              key: 'a',
              header: 'Amount (before VAT)',
              align: 'right',
              cell: (r) => (
                <>
                  <span className="whitespace-nowrap">{money(r.commercialAmount, r.currency)}</span>
                  <MobileMeta>
                    <SoBadge s={r.commercialStatus} />
                  </MobileMeta>
                </>
              ),
            },
            actionsColumn<SoListItem>(
              (r) => r.orderNumber,
              (r) => [
                { kind: 'open', to: '/crm/sales-orders/$id', params: { id: r.id } },
                // Same rule as the detail page's Edit button (draft order + commercial.sales_order.manage).
                r.commercialStatus === 'Draft' &&
                  can('sales_order.manage') && {
                    kind: 'edit',
                    to: '/crm/sales-orders/$id',
                    params: { id: r.id },
                    search: EDIT_SEARCH,
                  },
                printAction(r),
              ],
            ),
          ]}
          footer={
            q.data ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      {fromQuote ? <FromQuotationDialog onClose={() => setFromQuote(false)} onDone={open} /> : null}
    </>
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
      description="Pick a quotation the customer accepted. Leave the quantities as they are to order everything still open, or lower them to order part now."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!quotationId) return setProblem('Choose the quotation.');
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
          mutateNumbered(
            write,
            'SO',
            (n) => ({
              method: 'post',
              path: `${SO}/from-quotation`,
              body: {
                quotationId,
                orderNumber: n,
                orderDate: today(),
                projectId: null,
                customerPoRef: po.trim() || null,
                customerExternalRef: null,
                expectedServiceDate: serviceDate || null,
                notes: null,
                idempotencyKey: key,
                lineAllocations: allocations.length ? allocations : null,
              },
            }),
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
            hint={
              quotes.data && quotes.data.items.length === 0
                ? 'No accepted quotations yet. Record the customer’s acceptance on a quotation first.'
                : undefined
            }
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
          <AutoNumberField label="Order number" />
          <TextField
            label="Customer PO reference"
            value={po}
            onChange={(e) => setPo(e.target.value)}
            hint="The customer's purchase order number, if any."
          />
          <TextField
            label="Expected service date"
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
