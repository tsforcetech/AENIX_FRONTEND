import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { useLots, useStockCan, type LotBalance } from './stock-api';
import { daysUntil, fmt } from './stock-logic';
import { CONDITIONS, CUSTOMER, WAREHOUSE, words } from './wh-api';

const PAGE = 50;
export const EXPIRY_WINDOWS = [
  { value: '', label: 'Any expiry' },
  { value: '30', label: 'Expiring within 30 days' },
  { value: '60', label: 'Expiring within 60 days' },
  { value: '90', label: 'Expiring within 90 days' },
  { value: '180', label: 'Expiring within 180 days' },
];

const condLabel = (c: string) => words(c.charAt(0) + c.slice(1).toLowerCase());

export function ExpiryBadge({ date }: { date: string | null | undefined }) {
  const days = daysUntil(date);
  if (days == null) return null;
  if (days < 0) return <Badge tone="danger">Expired</Badge>;
  if (days <= 30) return <Badge tone="warning">{`${days} d left`}</Badge>;
  return null;
}

/** First receipt of a lot, or "several receipts" when more than one GRN fed it (BE-173 R1). */
function receivedCell(r: LotBalance) {
  const date = r.firstReceiptDateUtc ?? r.receiptDateUtc;
  if (r.hasMultipleReceipts)
    return (
      <span>
        {dt(date)} <span className="block text-caption text-fg-muted">several receipts</span>
      </span>
    );
  const grnId = r.grnId ?? r.firstGrnId;
  const grnNo = r.grnNumber ?? r.firstGrnNumber;
  return (
    <span>
      {dt(date)}
      {grnId ? (
        <Link
          to="/ops/warehouse/grns/$id"
          params={{ id: grnId }}
          className="block text-caption text-brand underline"
          onClick={(e) => e.stopPropagation()}
        >
          {grnNo ?? 'Open GRN'}
        </Link>
      ) : null}
    </span>
  );
}

/**
 * Lots & expiry (BE-173, BE-175): GET /stock/lots — one row per lot with production / expiry dates,
 * origin and HS code, pallet, location and where it was received. "Expiring within" is the server's
 * near-expiry filter. Quantities are the server's `displayQuantity` / `palletEquivalent`.
 */
export function LotsPage() {
  const can = useStockCan();
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [condition, setCondition] = useState('');
  const [expiring, setExpiring] = useState('');
  const [batch, setBatch] = useState('');
  const [pallet, setPallet] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<LotBalance>();
  const q = useLots(
    {
      customerId,
      warehouseId,
      conditionCode: condition,
      expiringWithinDays: expiring,
      batchLot: batch,
      palletReference: pallet,
      page,
      pageSize: PAGE,
    },
    can.stock,
  );
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };
  if (!can.stock)
    return (
      <div>
        <PageHeader title="Lots & expiry" />
        <StatusMessage kind="denied" title="You do not have permission to view stock" />
      </div>
    );
  const rows = q.data?.items ?? [];
  return (
    <ListPage
      title="Lots & expiry"
      description="Every lot in store with its production and expiry dates, origin, pallet and the receipt it came from."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Lots & expiry' }]}
      search={batch}
      onSearch={reset(setBatch)}
      searchPlaceholder="Batch / lot…"
      actions={
        <span className="flex flex-wrap gap-4">
          <Link to="/ops/warehouse/stock" className="text-body-s font-medium text-brand hover:underline">
            Stock on hand
          </Link>
          <Link to="/ops/warehouse/ageing" className="text-body-s font-medium text-brand hover:underline">
            Stock ageing
          </Link>
          <Link to="/ops/warehouse/shelf-life" className="text-body-s font-medium text-brand hover:underline">
            Shelf-life rules
          </Link>
        </span>
      }
      filterCount={[customerId, warehouseId, condition, expiring, pallet].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
        setCondition('');
        setExpiring('');
        setPallet('');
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
          <LookupPick
            label="Warehouse"
            spec={WAREHOUSE}
            value={warehouseId}
            onChange={reset(setWarehouseId)}
            allLabel="All warehouses"
          />
          <PickField label="Expiry" options={EXPIRY_WINDOWS} value={expiring} onChange={reset(setExpiring)} />
          <PickField
            label="Condition"
            options={[
              { value: '', label: 'All conditions' },
              ...CONDITIONS.map((c) => ({ value: c, label: condLabel(c) })),
            ]}
            value={condition}
            onChange={reset(setCondition)}
          />
          <TextField label="Pallet" value={pallet} onChange={(e) => reset(setPallet)(e.target.value)} />
        </>
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Lots"
        exportName="Lots"
        rows={rows}
        loading={q.isPending}
        rowKey={(r) => r.stockIdentityId}
        onRowClick={setOpen}
        rowLabel={(r) => `Open lot ${r.batchLot ?? r.customerSku}`}
        emptyTitle="No lots"
        emptyDescription="Nothing in store for these filters."
        columns={[
          {
            key: 'sku',
            header: 'Item',
            cell: (r) => (
              <span className="block min-w-0">
                <span className="block font-medium">{r.customerSku}</span>
                <span className="block truncate text-caption text-fg-muted">{r.productDescription}</span>
              </span>
            ),
          },
          { key: 'own', header: 'Owner', hideOnMobile: true, cell: (r) => r.customerName },
          { key: 'b', header: 'Batch / lot', cell: (r) => d(r.batchLot) },
          { key: 'p', header: 'Produced', hideOnMobile: true, cell: (r) => d(r.productionDate) },
          {
            key: 'e',
            header: 'Expiry',
            cell: (r) => (
              <span className="inline-flex items-center gap-2">
                {d(r.expiryDate)} <ExpiryBadge date={r.expiryDate} />
              </span>
            ),
          },
          {
            key: 'o',
            header: 'Origin · HS',
            hideOnMobile: true,
            cell: (r) => [r.originCountryCode, r.hsCode].filter(Boolean).join(' · ') || '—',
          },
          {
            key: 'loc',
            header: 'Location · pallet',
            hideOnMobile: true,
            cell: (r) => `${d(r.locationCode)} · ${d(r.palletReference)}`,
          },
          {
            key: 'c',
            header: 'Condition',
            hideOnMobile: true,
            cell: (r) => (
              <Badge tone={r.conditionCode === 'GOOD' ? 'success' : 'warning'}>
                {condLabel(r.conditionCode)}
              </Badge>
            ),
          },
          { key: 'rc', header: 'Received', hideOnMobile: true, cell: receivedCell },
          {
            key: 'q',
            header: 'On hand',
            cell: (r) => <span className="font-semibold">{d(r.displayQuantity)}</span>,
          },
          {
            key: 'plt',
            header: 'Pallets',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => (r.palletEquivalent == null ? '—' : fmt(r.palletEquivalent)),
          },
        ]}
      />
      {q.data ? (
        <Pagination page={page} pageSize={PAGE} total={Number(q.data.totalCount)} onPageChange={setPage} />
      ) : null}
      {open ? <LotDialog lot={open} onClose={() => setOpen(undefined)} /> : null}
    </ListPage>
  );
}

function LotDialog({ lot, onClose }: { lot: LotBalance; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} size="lg" title={`${lot.customerSku} — lot ${d(lot.batchLot)}`}>
      <div className="space-y-6">
        <DescriptionList
          columns={2}
          items={[
            { label: 'Owner', value: lot.customerName },
            { label: 'Warehouse · location', value: `${lot.warehouseName} · ${d(lot.locationCode)}` },
            { label: 'Produced', value: d(lot.productionDate) },
            { label: 'Expiry', value: d(lot.expiryDate) },
            { label: 'Country of origin', value: d(lot.originCountryCode) },
            { label: 'HS code', value: d(lot.hsCode) },
            { label: 'Pallet', value: d(lot.palletReference) },
            { label: 'Condition', value: condLabel(lot.conditionCode) },
            { label: 'On hand', value: d(lot.displayQuantity) },
            { label: 'In base unit', value: `${fmt(lot.physicalOnHand)} ${lot.baseUomCode}` },
            {
              label: 'Reserved · free',
              value: `${fmt(lot.reservedQuantity)} · ${fmt(lot.availableQuantity)}`,
            },
            {
              label: 'Pallet equivalent',
              value: lot.palletEquivalent == null ? 'No pallet level set' : fmt(lot.palletEquivalent),
            },
          ]}
        />
        <section className="space-y-2">
          <h3 className="text-body font-semibold">Received on</h3>
          <DataTable
            caption="Receipts of this lot"
            rows={lot.receiptProvenance ?? []}
            rowKey={(r) => `${r.grnId ?? ''}:${r.receiptAllocationId ?? ''}:${r.receiptDateUtc ?? ''}`}
            emptyTitle="No receipt recorded"
            emptyDescription="Stock received before receipts were tracked per lot."
            columns={[
              {
                key: 'g',
                header: 'GRN',
                cell: (r) =>
                  r.grnId ? (
                    <Link
                      to="/ops/warehouse/grns/$id"
                      params={{ id: r.grnId }}
                      className="text-brand underline"
                    >
                      {r.grnNumber ?? 'Open GRN'}
                    </Link>
                  ) : (
                    d(r.grnNumber)
                  ),
              },
              { key: 'd', header: 'Received', cell: (r) => dt(r.receiptDateUtc) },
              {
                key: 'q',
                header: 'Net received',
                align: 'right',
                cell: (r) => `${fmt(r.netReceivedBaseQuantity)} ${lot.baseUomCode}`,
              },
            ]}
          />
        </section>
      </div>
    </Dialog>
  );
}
