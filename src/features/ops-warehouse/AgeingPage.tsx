import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { useStockCan, type AgeingRow } from './stock-api';
import { ageingSummary, bucketLabel, fmt } from './stock-logic';
import { CUSTOMER, WAREHOUSE, WH, useWhGet, withQuery } from './wh-api';

const shelfTone = (b: string | null) =>
  b === 'Expired' ? 'danger' : b === '0-30 Days' ? 'warning' : b ? 'neutral' : undefined;

/**
 * Stock ageing (BE-184): GET /stock/ageing — how long each lot has been in the warehouse and how much
 * shelf life is left, as of a date. Lots without a known receipt date stay under "Unknown"; lots fed by
 * several receipts are aged from the first one.
 */
export function AgeingPage() {
  const can = useStockCan();
  const [asOf, setAsOf] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [batch, setBatch] = useState('');
  const q = useWhGet<AgeingRow[]>(
    withQuery(`${WH}/stock/ageing`, {
      asOfDate: asOf || undefined,
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
      batchLot: batch.trim() || undefined,
    }),
    can.stock,
  );
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const summary = useMemo(() => ageingSummary(rows), [rows]);
  if (!can.stock)
    return (
      <div>
        <PageHeader title="Stock ageing" />
        <StatusMessage kind="denied" title="You do not have permission to view stock" />
      </div>
    );
  return (
    <ListPage
      title="Stock ageing"
      description="How long each lot has been in store and how much shelf life it has left."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Stock ageing' }]}
      search={batch}
      onSearch={setBatch}
      searchPlaceholder="Batch / lot…"
      filterCount={[asOf, customerId, warehouseId].filter(Boolean).length}
      onClearFilters={() => {
        setAsOf('');
        setCustomerId('');
        setWarehouseId('');
      }}
      filters={
        <>
          <TextField
            label="As of"
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            hint="Blank = today"
          />
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={customerId}
            onChange={setCustomerId}
            allLabel="All customers"
          />
          <LookupPick
            label="Warehouse"
            spec={WAREHOUSE}
            value={warehouseId}
            onChange={setWarehouseId}
            allLabel="All warehouses"
          />
        </>
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <div className="px-5 pt-4">
        <DataTable
          caption="Age bands"
          rows={summary}
          rowKey={(r) => r.bucket}
          loading={q.isPending}
          emptyTitle="No stock"
          columns={[
            {
              key: 'b',
              header: 'Days in store',
              cell: (r) => <span className="font-medium">{r.bucket}</span>,
            },
            { key: 'l', header: 'Lots', align: 'right', cell: (r) => r.lots },
            { key: 'q', header: 'On hand (base units)', align: 'right', cell: (r) => fmt(r.onHand) },
          ]}
        />
      </div>
      <DataTable
        caption="Stock ageing by lot"
        exportName="Stock ageing"
        rows={rows}
        loading={q.isPending}
        rowKey={(r) => r.stockIdentityId}
        emptyTitle="No stock"
        emptyDescription="Nothing in store on this date for these filters."
        columns={[
          {
            key: 'sku',
            header: 'Item',
            cell: (r) => (
              <span className="block min-w-0">
                <span className="block font-medium">{r.customerSku}</span>
                <span className="block truncate text-caption text-fg-muted">{r.description}</span>
              </span>
            ),
          },
          { key: 'own', header: 'Owner', hideOnMobile: true, cell: (r) => r.customerName },
          { key: 'wh', header: 'Warehouse', hideOnMobile: true, cell: (r) => r.warehouseName },
          { key: 'b', header: 'Batch · pallet', cell: (r) => `${d(r.batchLot)} · ${d(r.palletReference)}` },
          {
            key: 'r',
            header: 'Received',
            hideOnMobile: true,
            cell: (r) => (
              <span>
                {dt(r.firstReceiptDateUtc ?? r.receiptDateUtc)}
                {r.hasMultipleReceipts ? (
                  <span className="block text-caption text-fg-muted">first of several receipts</span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'a',
            header: 'Days in store',
            align: 'right',
            cell: (r) => (r.daysInWarehouse == null ? 'Unknown' : fmt(r.daysInWarehouse)),
          },
          { key: 'ab', header: 'Age band', hideOnMobile: true, cell: (r) => bucketLabel(r.ageBucket) },
          { key: 'e', header: 'Expiry', hideOnMobile: true, cell: (r) => d(r.expiryDate) },
          {
            key: 's',
            header: 'Shelf life left',
            cell: (r) =>
              r.remainingShelfLifeDays == null ? (
                '—'
              ) : (
                <Badge tone={shelfTone(r.shelfLifeBucket) ?? 'neutral'}>
                  {r.shelfLifeBucket === 'Expired' ? 'Expired' : `${fmt(r.remainingShelfLifeDays)} d`}
                </Badge>
              ),
          },
          {
            key: 'q',
            header: 'On hand',
            align: 'right',
            cell: (r) => `${fmt(r.physicalOnHand)} ${r.baseUomCode}`,
          },
          {
            key: 'f',
            header: 'Free',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => fmt(r.availableQuantity),
          },
        ]}
      />
    </ListPage>
  );
}
