import { Link, useNavigate } from '@tanstack/react-router';
import { ImportDialog } from './ImportDialog';
import { ArrowDownToLine, ArrowUpFromLine, Boxes, ClipboardList, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { KpiCard } from '@/shared/ui/KpiCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ListChromeReset, ListPage, statusViews } from '@/shared/ui/ListPage';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { OutboundForm } from './OutboundPages';
import { DOC_LABEL, readRecent, type DocKind } from './recent';
import { AdjustmentForm, TransferForm } from './StockControlPages';
import { SetupTab } from './SetupTab';
import { UsageTab } from './UsageTab';
import { StatusBadge, useCan } from './WhCommon';
import { GrnForm, ProductListForm, conditionOptions } from './WhForms';
import {
  CUSTOMER,
  DISCREPANCY_STATUSES,
  WAREHOUSE,
  WH,
  qty,
  useAvailable,
  useWhGet,
  useWhWrite,
  whPath,
  withQuery,
  words,
  type InboundRow,
  type OutboundRow,
  type Register,
  distinctProductLists,
  inboundRowKey,
} from './wh-api';
import { PrintButton } from '@/features/documents/PrintButton';
import { actionsColumn } from '@/shared/ui/RowActions';

type Tab = 'inbound' | 'outbound' | 'stock' | 'movements' | 'discrepancies' | 'documents' | 'setup' | 'usage';
const PAGE = 25;

/** OP010 warehouse workspace (live API). The menu shows it only with operations.warehouse.view. */
export function WarehousePage() {
  const { principal } = useSession();
  const can = useCan();
  const [tab, setTab] = useState<Tab>('inbound');
  const [warehouseId, setWarehouseId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [form, setForm] = useState<'pl' | 'grn' | 'out' | 'transfer' | 'adjust' | 'import'>();
  if (!hasPermission(principal, 'operations.warehouse.view'))
    return (
      <div>
        <PageHeader title="Warehouse" />
        <StatusMessage kind="denied" title="You do not have permission to view the warehouse" />
      </div>
    );
  const tabs: { value: Tab; label: string; show: boolean }[] = [
    { value: 'inbound', label: 'Inbound', show: true },
    { value: 'outbound', label: 'Outbound', show: can('outbound_view') },
    { value: 'stock', label: 'Stock', show: can('stock_inquiry') },
    { value: 'movements', label: 'Movements', show: can('movement_view') },
    { value: 'discrepancies', label: 'Discrepancies', show: can('discrepancy_manage') },
    { value: 'documents', label: 'Transfers, counts & documents', show: true },
    { value: 'setup', label: 'Setup', show: true },
    {
      value: 'usage',
      label: 'Capacity & billing',
      show: can('capacity_view') || can('usage_view') || can('storage_calculate'),
    },
  ];
  const ctx = { warehouseId, customerId };
  return (
    <ListPage
      title="Warehouse"
      description="Receive, store and release customers' goods. Stock never goes below zero — the server refuses any movement that would."
      newItems={[
        ...(can('pl_manage') ? [{ label: 'Product list', onSelect: () => setForm('pl') }] : []),
        ...(can('grn_manage') ? [{ label: 'Goods receipt', onSelect: () => setForm('grn') }] : []),
        ...(can('outbound_manage') ? [{ label: 'Outbound request', onSelect: () => setForm('out') }] : []),
      ]}
      moreItems={
        can('pl_import') || can('grn_import') || can('outbound_import')
          ? [{ label: 'Import file', onSelect: () => setForm('import') }]
          : []
      }
      filterCount={[warehouseId, customerId].filter(Boolean).length}
      onClearFilters={() => {
        setWarehouseId('');
        setCustomerId('');
      }}
      filters={
        <>
          <LookupPick
            label="Warehouse"
            spec={WAREHOUSE}
            value={warehouseId}
            onChange={setWarehouseId}
            allLabel="All warehouses"
          />
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={customerId}
            onChange={setCustomerId}
            allLabel="All customers"
          />
        </>
      }
    >
      <div className="space-y-5">
        <Kpis ctx={ctx} />
        <Tabs
          label="Warehouse areas"
          items={tabs.filter((t) => t.show).map((t) => ({ value: t.value, label: t.label }))}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />
        {tab === 'inbound' ? <InboundTab ctx={ctx} /> : null}
        {tab === 'outbound' ? <OutboundTab ctx={ctx} /> : null}
        {tab === 'stock' ? <StockTab ctx={ctx} /> : null}
        {tab === 'movements' ? <MovementsTab ctx={ctx} /> : null}
        {tab === 'discrepancies' ? <DiscrepanciesTab ctx={ctx} /> : null}
        <ListChromeReset>
          {tab === 'documents' ? <DocumentsTab ctx={ctx} onNew={setForm} /> : null}
          {tab === 'setup' ? <SetupTab ctx={ctx} /> : null}
          {tab === 'usage' ? <UsageTab ctx={ctx} /> : null}
        </ListChromeReset>
        {form === 'pl' ? <ProductListForm open onClose={() => setForm(undefined)} /> : null}
        {form === 'grn' ? <GrnForm open onClose={() => setForm(undefined)} /> : null}
        {form === 'out' ? <OutboundForm open onClose={() => setForm(undefined)} /> : null}
        {form === 'import' ? (
          <ImportDialog
            open
            kinds={['ProductList', 'GRN', 'OutboundRequest']}
            onClose={() => setForm(undefined)}
          />
        ) : null}
        {form === 'transfer' ? <TransferForm open onClose={() => setForm(undefined)} /> : null}
        {form === 'adjust' ? (
          <AdjustmentForm
            open
            warehouseId={warehouseId}
            customerId={customerId}
            onClose={() => setForm(undefined)}
          />
        ) : null}
      </div>
    </ListPage>
  );
}

export interface Ctx {
  warehouseId: string;
  customerId: string;
}
const scope = (c: Ctx) => ({
  warehouseId: c.warehouseId || undefined,
  customerId: c.customerId || undefined,
});

function Kpis({ ctx }: { ctx: Ctx }) {
  const can = useCan();
  const inbound = useWhGet<Register<InboundRow>>(
    withQuery(`${WH}/inbound-register`, { ...scope(ctx), page: '1', pageSize: '200' }),
  );
  const outbound = useWhGet<Register<OutboundRow>>(
    withQuery(`${WH}/outbound-register`, { ...scope(ctx), page: '1', pageSize: '200' }),
    can('outbound_view'),
  );
  const disc = useWhGet<Row[]>(withQuery(`${WH}/discrepancies`, scope(ctx)), can('discrepancy_manage'));
  const pendingIn = distinctProductLists(
    (inbound.data?.items ?? []).filter((r) => r.pendingBaseQty > 0 && r.receiptStatus !== 'Closed'),
  ).length;
  const openOut = (outbound.data?.items ?? []).filter(
    (r) => r.outstandingBaseQty > 0 && !String(r.approvalStatus).startsWith('Cancelled'),
  ).length;
  const openDisc = (disc.data ?? []).filter(
    (r) => r.status === 'Open' || r.status === 'Investigating',
  ).length;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KpiCard
        label="Product lists awaiting goods"
        value={inbound.data ? pendingIn : '—'}
        icon={<ArrowDownToLine aria-hidden="true" />}
      />
      <KpiCard
        label="Outbound requests open"
        value={outbound.data ? openOut : '—'}
        icon={<ArrowUpFromLine aria-hidden="true" />}
      />
      <KpiCard
        label="Open discrepancies"
        value={disc.data ? openDisc : '—'}
        icon={<TriangleAlert aria-hidden="true" />}
      />
      <KpiCard
        label="Product lists in view"
        value={inbound.data ? inbound.data.totalCount : '—'}
        icon={<ClipboardList aria-hidden="true" />}
      />
    </div>
  );
}

function InboundTab({ ctx }: { ctx: Ctx }) {
  const navigate = useNavigate();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useWhGet<Register<InboundRow>>(
    withQuery(`${WH}/inbound-register`, {
      ...scope(ctx),
      plNumber: search.trim() || undefined,
      page: String(page),
      pageSize: String(PAGE),
    }),
  );
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Product lists"
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Product list number…"
        exportName="Inbound register"
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Inbound register"
          exportName="Inbound register"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(r) => inboundRowKey(r, (q.data?.items ?? []).indexOf(r))}
          onRowClick={(r) =>
            r.productListId &&
            void navigate({ to: '/ops/warehouse/product-lists/$id', params: { id: r.productListId } })
          }
          emptyTitle="No product lists"
          emptyDescription="Create a product list for goods a customer is sending, or record a goods receipt."
          columns={[
            {
              key: 'pl',
              header: 'Product list',
              cell: (r) => <span className="font-medium">{d(r.plNumber)}</span>,
            },
            { key: 'cu', header: 'Customer', cell: (r) => customers[String(r.customerId)] ?? '—' },
            {
              key: 'wh',
              header: 'Warehouse',
              hideOnMobile: true,
              cell: (r) => warehouses[r.warehouseId] ?? '—',
            },
            { key: 'eta', header: 'Expected', hideOnMobile: true, cell: (r) => dt(r.expectedArrivalUtc) },
            {
              key: 'grn',
              header: 'Goods receipt',
              cell: (r) =>
                r.grnNumber ? (
                  <div>
                    <span className="font-medium">{r.grnNumber}</span>
                    <span className="block text-caption text-fg-muted">Received {dt(r.receiptDateUtc)}</span>
                  </div>
                ) : (
                  <span className="text-fg-muted">Not received yet</span>
                ),
            },
            {
              key: 'vp',
              header: 'Verified · posted',
              hideOnMobile: true,
              cell: (r) =>
                r.grnNumber ? (
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge s={r.verificationStatus} />
                    <StatusBadge s={r.postingStatus} />
                  </div>
                ) : (
                  '—'
                ),
            },
            {
              key: 'q',
              header: 'Expected · received · verified',
              cell: (r) =>
                `${qty(r.totalExpectedBaseQty)} · ${qty(r.totalReportedBaseQty)} · ${qty(r.totalVerifiedBaseQty)}`,
            },
            {
              key: 's',
              header: 'Status',
              cell: (r) => (
                <div className="flex flex-wrap gap-1">
                  <StatusBadge s={r.receiptStatus} />
                  {r.openDiscrepancyCount ? (
                    <Badge tone="danger">{r.openDiscrepancyCount} issue(s)</Badge>
                  ) : null}
                </div>
              ),
            },
            // No edit or delete endpoint for product lists; receipt and verification stay on the page.
            actionsColumn<InboundRow>(
              (r) => d(r.plNumber),
              (r) => [
                r.productListId && {
                  kind: 'open',
                  to: '/ops/warehouse/product-lists/$id',
                  params: { id: r.productListId },
                },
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
    </Card>
  );
}

function OutboundTab({ ctx }: { ctx: Ctx }) {
  const navigate = useNavigate();
  const customers = useNames(CUSTOMER);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [dispatch, setDispatch] = useState('');
  const q = useWhGet<Register<OutboundRow>>(
    withQuery(`${WH}/outbound-register`, {
      ...scope(ctx),
      requestNumber: search.trim() || undefined,
      dispatchStatus: dispatch || undefined,
      page: String(page),
      pageSize: String(PAGE),
    }),
  );
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Outbound requests"
        views={[
          { value: '', label: 'All outbound requests' },
          ...['Pending', 'PartiallyDispatched', 'Dispatched'].map((x) => ({
            value: x,
            label: `${words(x)} requests`,
          })),
        ]}
        view={dispatch}
        viewLabel="Dispatch"
        onView={(v) => {
          setDispatch(v);
          setPage(1);
        }}
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Request number…"
        exportName="Outbound register"
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Outbound register"
          exportName="Outbound register"
          rows={q.data?.items}
          loading={q.isPending}
          rowKey={(r) => r.outboundRequestId}
          onRowClick={(r) =>
            void navigate({ to: '/ops/warehouse/outbound/$id', params: { id: r.outboundRequestId } })
          }
          emptyTitle="No outbound requests"
          columns={[
            {
              key: 'n',
              header: 'Request',
              cell: (r) => <span className="font-medium">{r.requestNumber}</span>,
            },
            { key: 'cu', header: 'Customer', cell: (r) => customers[r.customerId] ?? '—' },
            {
              key: 'q',
              header: 'Approved · dispatched · delivered',
              cell: (r) =>
                `${qty(r.totalApprovedBaseQty)} · ${qty(r.totalDispatchedBaseQty)} · ${qty(r.totalDeliveredBaseQty)}`,
            },
            { key: 'o', header: 'Outstanding', hideOnMobile: true, cell: (r) => qty(r.outstandingBaseQty) },
            {
              key: 's',
              header: 'Status',
              cell: (r) => (
                <div className="flex flex-wrap gap-1">
                  <StatusBadge s={r.approvalStatus} />
                  <StatusBadge s={r.reservationStatus} />
                  <StatusBadge s={r.dispatchStatus} label="Dispatch" />
                </div>
              ),
            },
            { key: 't', header: 'Last activity', hideOnMobile: true, cell: (r) => dt(r.lastActivityAtUtc) },
            // No edit or delete endpoint for outbound requests; decisions stay on the request page.
            actionsColumn<OutboundRow>(
              (r) => r.requestNumber,
              (r) => [
                { kind: 'open', to: '/ops/warehouse/outbound/$id', params: { id: r.outboundRequestId } },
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
    </Card>
  );
}

function StockTab({ ctx }: { ctx: Ctx }) {
  const can = useCan();
  const navigate = useNavigate();
  const write = useWhWrite();
  const customers = useNames(CUSTOMER);
  const [search, setSearch] = useState('');
  const [restricted, setRestricted] = useState(false);
  const [action, setAction] = useState<ActionSpec>();
  const [check, setCheck] = useState(false);
  const q = useAvailable({ ...scope(ctx), includeRestricted: restricted ? 'true' : undefined });
  const diag = useWhGet<Row[]>(
    withQuery(`${WH}/stock/diagnostic`, { warehouseId: ctx.warehouseId || undefined }),
    check,
  );
  const rows = useMemo(
    () =>
      (q.data ?? []).filter(
        (s) =>
          !search.trim() ||
          `${s.customerSku} ${s.batchLot ?? ''} ${s.serialNumber ?? ''}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ),
    [q.data, search],
  );
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Stock on hand"
        search={search}
        onSearch={setSearch}
        searchPlaceholder="SKU, batch or serial…"
        actions={
          ctx.customerId ? (
            <PrintButton
              documentTypeCode="STOCK_STATEMENT"
              label="Print stock statement"
              sourceResourceId={ctx.customerId}
              sourceLabel={`stock statement for ${customers[ctx.customerId] ?? 'this customer'}`}
            />
          ) : null
        }
        moreItems={[
          {
            label: 'Stock by item (pallets, cases, pieces)',
            onSelect: () => void navigate({ to: '/ops/warehouse/stock' }),
          },
          { label: 'Check stock integrity', onSelect: () => setCheck(true) },
        ]}
        filterCount={restricted ? 1 : 0}
        onClearFilters={() => setRestricted(false)}
        filters={
          can('restricted_stock_view') ? (
            <label className="flex items-center gap-2 text-body-s">
              <input
                type="checkbox"
                className="size-4"
                checked={restricted}
                onChange={(e) => setRestricted(e.target.checked)}
              />
              Include damaged, held and quarantined
            </label>
          ) : undefined
        }
      >
        {check && diag.data ? (
          <p role="status" className="mx-5 mt-3 rounded-lg border border-border-subtle p-3 text-body-s">
            {diag.data.filter((x) => !x.isConsistent).length === 0
              ? `All ${diag.data.length} stock balances agree with their movements.`
              : `${diag.data.filter((x) => !x.isConsistent).length} balance(s) disagree with their movements: ${diag.data
                  .filter((x) => !x.isConsistent)
                  .map((x) => d(x.mismatchDetails))
                  .join('; ')}`}
          </p>
        ) : null}
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Stock on hand"
          exportName="Stock on hand"
          rows={rows}
          loading={q.isPending}
          rowKey={(r) => r.stockIdentityId}
          emptyTitle="No stock"
          columns={[
            { key: 'sku', header: 'SKU', cell: (r) => <span className="font-medium">{r.customerSku}</span> },
            {
              key: 'cu',
              header: 'Owner',
              hideOnMobile: true,
              cell: (r) => customers[r.stockOwnerCustomerId] ?? '—',
            },
            {
              key: 'c',
              header: 'Condition',
              cell: (r) => (
                <Badge tone={r.conditionCode === 'GOOD' ? 'success' : 'warning'}>
                  {words(r.conditionCode)}
                </Badge>
              ),
            },
            {
              key: 'b',
              header: 'Batch / expiry',
              hideOnMobile: true,
              cell: (r) => `${d(r.batchLot)} · ${d(r.expiryDate)}${r.isExpired ? ' (expired)' : ''}`,
            },
            {
              key: 'oh',
              header: 'On hand',
              align: 'right',
              cell: (r) => `${qty(r.physicalOnHand)} ${r.baseUomCode}`,
            },
            {
              key: 'rs',
              header: 'Reserved',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => qty(r.reservedQuantity),
            },
            {
              key: 'av',
              header: 'Free',
              align: 'right',
              cell: (r) => <span className="font-semibold">{qty(r.availableQuantity)}</span>,
            },
            {
              key: 'x',
              header: '',
              cell: (r) =>
                can('receipt_correct') ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setAction({
                        title: `Change condition of ${r.customerSku}`,
                        description:
                          'Moves quantity between conditions (e.g. good → damaged). The total on hand does not change.',
                        schema: 'ReclassifyStockConditionRequest',
                        include: ['targetConditionCode', 'quantity', 'reason', 'evidenceReference'],
                        required: ['targetConditionCode', 'quantity', 'reason'],
                        options: {
                          targetConditionCode: conditionOptions.filter((o) => o.value !== r.conditionCode),
                        },
                        extra: { stockIdentityId: r.stockIdentityId, idempotencyKey: newIdempotencyKey() },
                        check: (b) =>
                          Number(b.quantity) > r.physicalOnHand
                            ? `Only ${qty(r.physicalOnHand)} on hand.`
                            : undefined,
                        path: `${WH}/stock/reclassify-condition`,
                        submitLabel: 'Change condition',
                        done: 'Condition changed',
                      })
                    }
                  >
                    Condition
                  </Button>
                ) : null,
            },
          ]}
        />
        <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      </ListPage>
    </Card>
  );
}

const MOVEMENT_TYPES = [
  'VerifiedReceipt',
  'PutawayMove',
  'VerifiedDispatch',
  'GoodsReturn',
  'TransferDispatch',
  'TransferReceipt',
  'StockAdjustment',
  'InboundCorrection',
  'ConditionReclassification',
];

function MovementsTab({ ctx }: { ctx: Ctx }) {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const q = useWhGet<Row[]>(
    withQuery(`${WH}/stock/movements`, { ...scope(ctx), page: String(page), pageSize: '50' }),
  );
  const rows = (q.data ?? []).filter((m) => !type || m.movementType === type);
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Movements"
        views={[
          { value: '', label: 'All movements' },
          ...MOVEMENT_TYPES.map((t) => ({ value: t, label: words(t) })),
        ]}
        view={type}
        viewLabel="Movement type"
        onView={setType}
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Stock movements"
          exportName="Stock movements"
          rows={rows}
          loading={q.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No movements"
          columns={[
            { key: 't', header: 'When', cell: (r) => dt(r.effectiveTimestampUtc) },
            { key: 'k', header: 'Movement', cell: (r) => words(r.movementType) },
            {
              key: 'q',
              header: 'Change',
              align: 'right',
              cell: (r) => (
                <span
                  className={Number(r.baseQuantityDelta) < 0 ? 'text-danger' : 'text-success'}
                >{`${Number(r.baseQuantityDelta) > 0 ? '+' : ''}${qty(r.baseQuantityDelta)} ${d(r.baseUomCode)}`}</span>
              ),
            },
            { key: 'c', header: 'Condition', hideOnMobile: true, cell: (r) => words(r.conditionCode) },
            { key: 'b', header: 'Batch', hideOnMobile: true, cell: (r) => d(r.batchLot) },
            { key: 'doc', header: 'Document', hideOnMobile: true, cell: (r) => <MovementDoc m={r} /> },
            { key: 'why', header: 'Reason', hideOnMobile: true, cell: (r) => d(r.reason) },
          ]}
          footer={
            <div className="flex items-center justify-between px-5 py-3 text-body-s">
              <span className="text-fg-muted">Page {page}</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Newer
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={(q.data?.length ?? 0) < 50}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Older
                </Button>
              </div>
            </div>
          }
        />
      </ListPage>
    </Card>
  );
}

const DOC_ROUTE: Record<string, { to: string; kind?: DocKind }> = {
  GRN: { to: '/ops/warehouse/grns/$id' },
  GoodsReceiptNote: { to: '/ops/warehouse/grns/$id' },
  Dispatch: { to: '/ops/warehouse/dispatches/$id' },
  WarehouseDispatch: { to: '/ops/warehouse/dispatches/$id' },
  Return: { to: '/ops/warehouse/returns/$id' },
  WarehouseReturn: { to: '/ops/warehouse/returns/$id' },
  Transfer: { to: '/ops/warehouse/transfers/$id' },
  WarehouseTransfer: { to: '/ops/warehouse/transfers/$id' },
  StockAdjustment: { to: '/ops/warehouse/stock-adjustments/$id' },
};

/** Links a movement to the document that caused it, when the page exists. */
function MovementDoc({ m }: { m: Row }) {
  const t = String(m.sourceDocumentType ?? '');
  const id = m.adjustmentId ?? m.transferId ?? m.returnId ?? m.sourceDocumentId;
  const route = m.adjustmentId
    ? DOC_ROUTE.StockAdjustment
    : m.transferId
      ? DOC_ROUTE.Transfer
      : m.returnId
        ? DOC_ROUTE.Return
        : DOC_ROUTE[t];
  if (!route || typeof id !== 'string') return <>{words(t) || '—'}</>;
  return (
    <Link to={route.to} params={{ id }} className="text-brand underline">
      {words(t) || 'Open'}
    </Link>
  );
}

function DiscrepanciesTab({ ctx }: { ctx: Ctx }) {
  const can = useCan();
  const write = useWhWrite();
  const [status, setStatus] = useState('');
  const [action, setAction] = useState<ActionSpec>();
  const q = useWhGet<Row[]>(withQuery(`${WH}/discrepancies`, { ...scope(ctx), status: status || undefined }));
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Discrepancies"
        views={statusViews('Discrepancies', DISCREPANCY_STATUSES, (x) => words(x))}
        view={status}
        onView={setStatus}
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Receipt discrepancies"
          rows={q.data}
          loading={q.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No discrepancies"
          columns={[
            { key: 'w', header: 'Raised', cell: (r) => dt(r.createdAtUtc) },
            {
              key: 'c',
              header: 'Issue',
              cell: (r) => <span className="font-medium">{words(r.category)}</span>,
            },
            {
              key: 'q',
              header: 'Expected · actual',
              cell: (r) => `${qty(r.expectedQuantity)} · ${qty(r.actualQuantity)} ${d(r.uomCode)}`,
            },
            {
              key: 'sev',
              header: 'Severity',
              hideOnMobile: true,
              cell: (r) => <Badge tone={r.severity === 'High' ? 'danger' : 'warning'}>{d(r.severity)}</Badge>,
            },
            {
              key: 'doc',
              header: 'Document',
              hideOnMobile: true,
              cell: (r) =>
                r.grnId ? (
                  <Link
                    to="/ops/warehouse/grns/$id"
                    params={{ id: String(r.grnId) }}
                    className="text-brand underline"
                  >
                    GRN
                  </Link>
                ) : r.productListId ? (
                  <Link
                    to="/ops/warehouse/product-lists/$id"
                    params={{ id: String(r.productListId) }}
                    className="text-brand underline"
                  >
                    Product list
                  </Link>
                ) : (
                  '—'
                ),
            },
            { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
            {
              key: 'x',
              header: '',
              cell: (r) =>
                r.status !== 'Closed' && can('discrepancy_dispose') ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setAction({
                        title: `Resolve: ${words(r.category)}`,
                        description: 'Record what was decided and by whom it was authorised.',
                        schema: 'RecordDiscrepancyDispositionRequest',
                        include: ['status', 'proposedResolution', 'authorizedDisposition'],
                        required: ['status'],
                        choices: { status: DISCREPANCY_STATUSES.filter((s) => s !== 'Open') },
                        initial: {
                          proposedResolution: r.proposedResolution,
                          authorizedDisposition: r.authorizedDisposition,
                        },
                        extra: { concurrencyStamp: r.concurrencyStamp },
                        path: whPath('discrepancies', String(r.id), '/disposition'),
                        submitLabel: 'Save',
                        done: 'Discrepancy updated',
                      })
                    }
                  >
                    Resolve
                  </Button>
                ) : null,
            },
          ]}
        />
        <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      </ListPage>
    </Card>
  );
}

const DOC_PATH: Record<DocKind, string> = {
  grns: '/ops/warehouse/grns/$id',
  'release-orders': '/ops/warehouse/release-orders/$id',
  dispatches: '/ops/warehouse/dispatches/$id',
  pods: '/ops/warehouse/pods/$id',
  returns: '/ops/warehouse/returns/$id',
  transfers: '/ops/warehouse/transfers/$id',
  'stock-counts': '/ops/warehouse/stock-counts/$id',
  'stock-adjustments': '/ops/warehouse/stock-adjustments/$id',
};

function DocumentsTab({ ctx, onNew }: { ctx: Ctx; onNew: (f: 'transfer' | 'adjust') => void }) {
  const can = useCan();
  const navigate = useNavigate();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [kind, setKind] = useState<DocKind>('grns');
  const [docId, setDocId] = useState('');
  const recent = readRecent();
  return (
    <div className="space-y-5">
      <Card>
        <CardBody>
          <h2 className="mb-3 text-title-s font-semibold">Start</h2>
          <div className="flex flex-wrap gap-2">
            {can('transfer_manage') ? (
              <Button variant="secondary" onClick={() => onNew('transfer')}>
                Transfer between warehouses
              </Button>
            ) : null}
            {can('count_manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Start a stock count',
                    description:
                      'Takes a snapshot of book stock to count against. Choose a customer to count only their goods.',
                    schema: 'StartStockCountRequest',
                    include: ['warehouseId', 'ownerCustomerId'],
                    required: ['warehouseId'],
                    lookups: { warehouseId: WAREHOUSE, ownerCustomerId: CUSTOMER },
                    initial: { warehouseId: ctx.warehouseId, ownerCustomerId: ctx.customerId },
                    extra: { productId: null, warehouseLocationId: null, snapshotTimestampUtc: null },
                    path: `${WH}/stock-counts`,
                    submitLabel: 'Start count',
                    done: 'Count started',
                    onDone: (r) => {
                      const id = (r?.header as Row | undefined)?.id;
                      if (typeof id === 'string')
                        void navigate({ to: '/ops/warehouse/stock-counts/$id', params: { id } });
                    },
                  })
                }
              >
                Stock count
              </Button>
            ) : null}
            {can('adjustment_prepare') ? (
              <Button variant="secondary" onClick={() => onNew('adjust')}>
                Stock adjustment
              </Button>
            ) : null}
            {can('reserve') && ctx.warehouseId ? (
              <Button
                variant="ghost"
                disabled={write.isPending}
                onClick={() =>
                  write.mutate({
                    method: 'post',
                    path: withQuery(`${WH}/reservations/expire`, { warehouseId: ctx.warehouseId }),
                  })
                }
              >
                Expire overdue reservations
              </Button>
            ) : null}
          </div>
          {write.data && typeof write.data.expiredCount === 'number' ? (
            <p role="status" className="mt-2 text-body-s text-fg-muted">
              {write.data.expiredCount} reservation(s) expired.
            </p>
          ) : null}
          {write.error && !action ? <ErrorNote error={write.error} /> : null}
        </CardBody>
      </Card>
      <Card>
        <CardBody>
          <h2 className="text-title-s font-semibold">Recent documents</h2>
          <p className="mb-3 text-body-s text-fg-muted">
            Receipts, releases, dispatches, deliveries, returns, transfers, counts and adjustments you opened
            on this device. The server does not list these yet.
          </p>
          {recent.length === 0 ? (
            <p className="text-body-s text-fg-muted">None yet.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {recent.map((r) => (
                <li
                  key={`${r.kind}-${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-body-s"
                >
                  <Link
                    to={DOC_PATH[r.kind]}
                    params={{ id: r.id }}
                    className="font-medium text-brand underline"
                  >
                    {DOC_LABEL[r.kind]} {r.number}
                  </Link>
                  <span className="text-caption text-fg-muted">{dt(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const id = docId.trim();
              if (id) void navigate({ to: DOC_PATH[kind], params: { id } });
            }}
          >
            <div className="w-56">
              <PickField
                label="Document type"
                required
                options={(Object.keys(DOC_LABEL) as DocKind[]).map((k) => ({
                  value: k,
                  label: DOC_LABEL[k],
                }))}
                value={kind}
                onChange={(v) => setKind(v as DocKind)}
              />
            </div>
            <div className="w-80">
              <TextField label="Document id" value={docId} onChange={(e) => setDocId(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary" icon={<Boxes aria-hidden="true" />}>
              Open
            </Button>
          </form>
        </CardBody>
      </Card>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
