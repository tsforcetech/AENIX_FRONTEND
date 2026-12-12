import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { Money } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { formatDate } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import { PoCreateForm } from './PoCreateForm';
import {
  COMMERCIAL_STATUSES,
  PO_PERM,
  poTone,
  statusLabel,
  usePurchaseOrders,
  type PurchaseOrderListItem,
} from './po-api';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE_SIZE = 25;

const vendor = (r: PurchaseOrderListItem) => r.vendorName ?? r.vendorCode ?? '—';
const PoStatus = ({ r }: { r: PurchaseOrderListItem }) => (
  <Badge tone={poTone(r.commercialStatus)}>{statusLabel(r.commercialStatus)}</Badge>
);

const columns: Column<PurchaseOrderListItem>[] = [
  {
    key: 'date',
    header: 'Date',
    hideOnMobile: true,
    cell: (r) => <span className="whitespace-nowrap">{formatDate(r.poDate)}</span>,
  },
  {
    key: 'number',
    header: 'Purchase order',
    cell: (r) => (
      <div>
        <Link to="/ops/purchase-orders/$poId" params={{ poId: r.id }} className={numberLinkClass}>
          {r.poNumber}
        </Link>
        <MobileMeta>
          {vendor(r)} · {formatDate(r.poDate)}
        </MobileMeta>
      </div>
    ),
  },
  {
    key: 'ref',
    header: 'Reference',
    hideOnMobile: true,
    cell: (r) =>
      r.sourceType === 'DirectProcurement'
        ? r.jobNumber
          ? `Direct · job ${r.jobNumber}`
          : 'Direct purchase'
        : `From job ${r.jobNumber ?? ''}`.trim(),
  },
  { key: 'vendor', header: 'Vendor', hideOnMobile: true, cell: vendor },
  {
    key: 'status',
    header: 'Status',
    hideOnMobile: true,
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <PoStatus r={r} />
        <span className="text-caption text-fg-muted">
          Vendor: {statusLabel(r.vendorResponseStatus)} · {statusLabel(r.fulfillmentStatus)}
        </span>
      </div>
    ),
  },
  {
    key: 'total',
    header: 'Total',
    align: 'right',
    cell: (r) => (
      <>
        {r.costVisible && r.agreedTotalAmount != null ? (
          <Money amount={r.agreedTotalAmount} currency={r.currency} />
        ) : (
          <span className="text-fg-muted">—</span>
        )}
        <MobileMeta>
          <PoStatus r={r} />
        </MobileMeta>
      </>
    ),
  },
];

/** OP008 purchase-order register (live). */
export function PoListPage() {
  const { principal } = useSession();
  const navigate = useNavigate();
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const list = usePurchaseOrders({ search, status, page, pageSize: PAGE_SIZE });
  const canDirect = hasPermission(principal, PO_PERM('po_manage'));
  const canConvert = hasPermission(principal, PO_PERM('po_convert'));
  const printAction = usePrintRowAction<PurchaseOrderListItem>(
    'PURCHASE_ORDER',
    (r) => r.id,
    (r) => r.poNumber,
  );
  if (!hasPermission(principal, PO_PERM('po_view')))
    return (
      <div>
        <PageHeader title="Purchase orders" />
        <StatusMessage kind="denied" title="You do not have permission to view purchase orders" />
      </div>
    );
  return (
    <>
      <ListPage
        title="Purchase orders"
        description="Buying from vendors — direct purchases and purchase orders raised from job vendor assignments."
        views={statusViews('Purchase orders', COMMERCIAL_STATUSES, statusLabel, 'All')}
        view={status}
        onView={(s) => {
          setStatus(s);
          setPage(1);
        }}
        newLabel="New purchase order"
        onNew={canDirect || canConvert ? () => setCreating(true) : undefined}
        search={search}
        onSearch={(q) => {
          setSearch(q);
          setPage(1);
        }}
        searchPlaceholder="PO number"
      >
        {list.error ? (
          <ErrorNote error={list.error} />
        ) : (
          <DataTable
            caption="Purchase orders"
            columns={[
              ...columns,
              actionsColumn<PurchaseOrderListItem>(
                (r) => r.poNumber,
                (r) => [
                  { kind: 'open', to: '/ops/purchase-orders/$poId', params: { poId: r.id } },
                  // Same rule as the detail page's Edit button (draft + manage permission).
                  r.commercialStatus === 'Draft' &&
                    canDirect && {
                      kind: 'edit',
                      to: '/ops/purchase-orders/$poId',
                      params: { poId: r.id },
                      search: EDIT_SEARCH,
                    },
                  printAction(r),
                ],
              ),
            ]}
            rows={list.data?.items}
            loading={list.isPending}
            rowKey={(r) => r.id}
            onRowClick={(r) => void navigate({ to: '/ops/purchase-orders/$poId', params: { poId: r.id } })}
            emptyTitle={search || status !== 'All' ? 'No purchase orders match' : 'No purchase orders yet'}
            emptyDescription="Direct purchases and orders raised from job vendor assignments appear here."
            footer={
              list.data ? (
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={list.data.totalCount}
                  onPageChange={setPage}
                />
              ) : undefined
            }
          />
        )}
      </ListPage>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New purchase order" size="xl">
        {creating ? (
          <PoCreateForm
            canDirect={canDirect}
            canConvert={canConvert}
            onDone={(id) => {
              setCreating(false);
              if (id) void navigate({ to: '/ops/purchase-orders/$poId', params: { poId: id } });
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}
