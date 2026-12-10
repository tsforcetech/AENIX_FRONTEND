import { useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { ListToolbar, statusTabs } from '@/shared/ui/ListToolbar';
import { DocRef, Money } from '@/shared/ui/Money';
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
import { usePrintColumn } from '@/features/documents/PrintButton';

const PAGE_SIZE = 25;

const columns: Column<PurchaseOrderListItem>[] = [
  {
    key: 'number',
    header: 'Purchase order',
    cell: (r) => (
      <div>
        <DocRef>{r.poNumber}</DocRef>
        <p className="mt-1 text-caption text-fg-muted">
          {r.sourceType === 'DirectProcurement' ? 'Direct purchase' : `From job ${r.jobNumber ?? ''}`.trim()}
        </p>
      </div>
    ),
  },
  {
    key: 'vendor',
    header: 'Vendor',
    cell: (r) => (
      <div className="min-w-40">
        <p className="font-medium">{r.vendorName ?? r.vendorCode ?? '—'}</p>
        {r.jobNumber && r.sourceType === 'DirectProcurement' ? (
          <p className="mt-0.5 text-caption text-fg-muted">Job {r.jobNumber}</p>
        ) : null}
      </div>
    ),
  },
  {
    key: 'date',
    header: 'PO date',
    hideOnMobile: true,
    cell: (r) => <span className="whitespace-nowrap">{formatDate(r.poDate)}</span>,
  },
  {
    key: 'total',
    header: 'Total',
    align: 'right',
    hideOnMobile: true,
    cell: (r) =>
      r.costVisible && r.agreedTotalAmount != null ? (
        <div className="text-right">
          <Money amount={r.agreedTotalAmount} />
          <p className="text-caption text-fg-muted">{r.currency}</p>
        </div>
      ) : (
        <span className="text-fg-muted">—</span>
      ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={poTone(r.commercialStatus)}>{statusLabel(r.commercialStatus)}</Badge>
        <span className="text-caption text-fg-muted">
          Vendor: {statusLabel(r.vendorResponseStatus)} · {statusLabel(r.fulfillmentStatus)}
        </span>
      </div>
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
  const printCol = usePrintColumn<PurchaseOrderListItem>(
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
    <div>
      <PageHeader
        title="Purchase orders"
        description="Buying from vendors — direct purchases and purchase orders raised from job vendor assignments."
        actions={
          canDirect || canConvert ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
              New purchase order
            </Button>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          tabs={statusTabs(COMMERCIAL_STATUSES).map((t) => ({ ...t, label: statusLabel(t.label) }))}
          status={status}
          onStatus={(s) => {
            setStatus(s);
            setPage(1);
          }}
          search={search}
          onSearch={(q) => {
            setSearch(q);
            setPage(1);
          }}
          searchPlaceholder="Search PO number"
        />
        {list.error ? (
          <div className="p-5">
            <ErrorNote error={list.error} />
          </div>
        ) : (
          <DataTable
            caption="Purchase orders"
            exportName="Purchase orders"
            columns={[...columns, ...printCol]}
            rows={list.data?.items}
            loading={list.isPending}
            rowKey={(r) => r.id}
            onRowClick={(r) => void navigate({ to: '/ops/purchase-orders/$poId', params: { poId: r.id } })}
            emptyTitle={search || status !== 'All' ? 'No purchase orders match' : 'No purchase orders yet'}
            emptyDescription={
              (canDirect || canConvert) && !search
                ? 'Use “New purchase order” to create the first one.'
                : undefined
            }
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
      </Card>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New purchase order" size="lg">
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
    </div>
  );
}
