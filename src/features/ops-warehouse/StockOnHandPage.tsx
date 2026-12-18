import { Link } from '@tanstack/react-router';
import { Boxes, CalendarClock, Layers, PackageCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { DataTable } from '@/shared/ui/DataTable';
import { KpiCard } from '@/shared/ui/KpiCard';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { daysUntil, formatSplit, palletEquivalent, type PackLevel } from './packs';
import { useStockData, type ItemMaster } from './stock-data';
import { CUSTOMER, WAREHOUSE, WH_PERM, qty, words, type AvailableStock } from './wh-api';

type View = 'item' | 'batch';
const EXPIRY_WINDOWS = [
  { value: '', label: 'Any expiry' },
  { value: '30', label: 'Expiring within 30 days' },
  { value: '60', label: 'Expiring within 60 days' },
  { value: '90', label: 'Expiring within 90 days' },
  { value: 'expired', label: 'Expired' },
];

interface ItemRow {
  key: string;
  productId: string;
  sku: string;
  description: string;
  ownerId: string;
  base: string;
  levels: PackLevel[];
  onHand: number;
  reserved: number;
  free: number;
  restricted: number;
  batches: number;
  nearestExpiry: string | null;
}

const condLabel = (c: string) => words(c.charAt(0) + c.slice(1).toLowerCase());
const pallets = (n: number | null) => (n == null ? '—' : qty(Math.round(n * 100) / 100));

function expiryBadge(date: string | null | undefined, expired?: boolean) {
  const days = daysUntil(date);
  if (expired || (days != null && days < 0)) return <Badge tone="danger">Expired</Badge>;
  if (days != null && days <= 30) return <Badge tone="warning">{days} d</Badge>;
  return null;
}

/** Stock on hand (OP010): per item in pallets + cases + pieces, or per batch, with expiry. */
export function StockOnHandPage() {
  const { principal } = useSession();
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [view, setView] = useState<View>('item');
  const [expiry, setExpiry] = useState('');
  const [condition, setCondition] = useState('');
  const [search, setSearch] = useState('');
  const data = useStockData(customerId, warehouseId);
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const items = useMemo(() => new Map((data.items.data ?? []).map((p) => [p.id, p])), [data.items.data]);

  const lines = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (data.stock.data ?? []).filter((s) => {
      const p = items.get(s.productId);
      if (
        t &&
        !`${s.customerSku} ${p?.description ?? ''} ${s.batchLot ?? ''} ${s.serialNumber ?? ''}`
          .toLowerCase()
          .includes(t)
      )
        return false;
      if (condition === 'GOOD' && s.conditionCode !== 'GOOD') return false;
      if (condition === 'OTHER' && s.conditionCode === 'GOOD') return false;
      if (expiry) {
        const days = daysUntil(s.expiryDate);
        if (expiry === 'expired') return s.isExpired || (days != null && days < 0);
        if (days == null || days < 0 || days > Number(expiry)) return false;
      }
      return Number(s.physicalOnHand) !== 0;
    });
  }, [data.stock.data, items, search, condition, expiry]);

  const levelsFor = (s: { productId: string; baseUomCode: string }) =>
    data.levelsOf(s.productId, s.baseUomCode);

  const byItem = useMemo(() => {
    const m = new Map<string, ItemRow>();
    for (const s of lines) {
      const p: ItemMaster | undefined = items.get(s.productId);
      const k = `${s.productId}`;
      const r =
        m.get(k) ??
        ({
          key: k,
          productId: s.productId,
          sku: s.customerSku,
          description: p?.description ?? '',
          ownerId: s.stockOwnerCustomerId,
          base: s.baseUomCode,
          levels: data.levelsOf(s.productId, s.baseUomCode),
          onHand: 0,
          reserved: 0,
          free: 0,
          restricted: 0,
          batches: 0,
          nearestExpiry: null,
        } satisfies ItemRow);
      r.onHand += Number(s.physicalOnHand);
      r.reserved += Number(s.reservedQuantity);
      r.free += Number(s.availableQuantity);
      if (s.conditionCode !== 'GOOD' || s.isExpired) r.restricted += Number(s.physicalOnHand);
      r.batches += 1;
      if (s.expiryDate && (!r.nearestExpiry || s.expiryDate < r.nearestExpiry))
        r.nearestExpiry = s.expiryDate;
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => a.sku.localeCompare(b.sku));
    // levelsOf is derived from the same queries
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, items, data.conversions.data]);

  const totals = useMemo(() => {
    let plt = 0;
    let hasPlt = false;
    for (const r of byItem) {
      const p = palletEquivalent(r.onHand, r.levels);
      if (p != null) {
        plt += p;
        hasPlt = true;
      }
    }
    const soon = lines.filter((s) => {
      const days = daysUntil(s.expiryDate);
      return days != null && days >= 0 && days <= 30;
    }).length;
    const expired = lines.filter((s) => s.isExpired || (daysUntil(s.expiryDate) ?? 1) < 0).length;
    return { plt: hasPlt ? plt : null, soon, expired };
  }, [byItem, lines]);

  if (!hasPermission(principal, WH_PERM('stock_inquiry')))
    return (
      <div>
        <PageHeader title="Stock on hand" />
        <StatusMessage kind="denied" title="You do not have permission to view stock" />
      </div>
    );
  return (
    <ListPage
      title="Stock on hand"
      description="What each customer has in store — in pallets, cases and pieces — with batches and expiry."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Stock on hand' }]}
      views={[
        { value: 'item', label: 'Stock on hand by item' },
        { value: 'batch', label: 'Stock on hand by batch' },
      ]}
      view={view}
      onView={(v) => setView(v as View)}
      viewLabel="Group"
      search={search}
      onSearch={setSearch}
      searchPlaceholder="SKU, description, batch or serial…"
      actions={
        <Link to="/ops/warehouse/items" className="text-body-s font-medium text-brand hover:underline">
          Items
        </Link>
      }
      filterCount={[customerId, warehouseId, expiry, condition].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
        setExpiry('');
        setCondition('');
      }}
      filters={
        <>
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
          <PickField label="Expiry" options={EXPIRY_WINDOWS} value={expiry} onChange={setExpiry} />
          {data.canRestricted ? (
            <PickField
              label="Condition"
              options={[
                { value: '', label: 'All conditions' },
                { value: 'GOOD', label: 'Good only' },
                { value: 'OTHER', label: 'Damaged, held, quarantined, expired' },
              ]}
              value={condition}
              onChange={setCondition}
            />
          ) : null}
        </>
      }
    >
      <div className="grid gap-4 px-5 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Items in stock"
          value={data.stock.data ? byItem.length : '—'}
          icon={<Boxes aria-hidden="true" />}
        />
        <KpiCard
          label="Pallets (where items have a pallet level)"
          value={data.stock.data ? pallets(totals.plt) : '—'}
          icon={<Layers aria-hidden="true" />}
        />
        <KpiCard
          label="Batches expiring in 30 days"
          value={data.stock.data ? totals.soon : '—'}
          icon={<CalendarClock aria-hidden="true" />}
        />
        <KpiCard
          label="Expired batches"
          value={data.stock.data ? totals.expired : '—'}
          icon={<PackageCheck aria-hidden="true" />}
        />
      </div>
      {data.stock.error ? <ErrorNote error={data.stock.error} /> : null}
      {view === 'item' ? (
        <DataTable
          caption="Stock on hand by item"
          exportName="Stock on hand by item"
          rows={byItem}
          loading={data.stock.isPending}
          rowKey={(r) => r.key}
          emptyTitle="No stock"
          emptyDescription="Nothing in store for these filters."
          columns={[
            {
              key: 'sku',
              header: 'Item',
              cell: (r) => (
                <span className="block min-w-0">
                  <span className="block font-medium">{r.sku}</span>
                  <span className="block truncate text-caption text-fg-muted">{r.description}</span>
                </span>
              ),
            },
            { key: 'own', header: 'Owner', hideOnMobile: true, cell: (r) => customers[r.ownerId] ?? '—' },
            {
              key: 'oh',
              header: 'On hand',
              cell: (r) => <span className="font-semibold">{formatSplit(r.onHand, r.levels)}</span>,
            },
            {
              key: 'base',
              header: 'In base unit',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => `${qty(r.onHand)} ${r.base}`,
            },
            {
              key: 'plt',
              header: 'Pallets',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => pallets(palletEquivalent(r.onHand, r.levels)),
            },
            {
              key: 'rs',
              header: 'Reserved',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => formatSplit(r.reserved, r.levels),
            },
            { key: 'fr', header: 'Free', align: 'right', cell: (r) => formatSplit(r.free, r.levels) },
            {
              key: 'rx',
              header: 'Not usable',
              align: 'right',
              hideOnMobile: true,
              cell: (r) =>
                r.restricted ? (
                  <span className="text-warning">{formatSplit(r.restricted, r.levels)}</span>
                ) : (
                  '—'
                ),
            },
            { key: 'bt', header: 'Batches', align: 'right', hideOnMobile: true, cell: (r) => r.batches },
            {
              key: 'ex',
              header: 'Nearest expiry',
              hideOnMobile: true,
              cell: (r) => (
                <span className="inline-flex items-center gap-2">
                  {d(r.nearestExpiry?.slice(0, 10))} {expiryBadge(r.nearestExpiry)}
                </span>
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          caption="Stock on hand by batch"
          exportName="Stock on hand by batch"
          rows={lines}
          loading={data.stock.isPending}
          rowKey={(r: AvailableStock) => r.stockIdentityId}
          emptyTitle="No stock"
          emptyDescription="Nothing in store for these filters."
          columns={[
            {
              key: 'sku',
              header: 'Item',
              cell: (r) => (
                <span className="block min-w-0">
                  <span className="block font-medium">{r.customerSku}</span>
                  <span className="block truncate text-caption text-fg-muted">
                    {items.get(r.productId)?.description ?? ''}
                  </span>
                </span>
              ),
            },
            {
              key: 'own',
              header: 'Owner',
              hideOnMobile: true,
              cell: (r) => customers[r.stockOwnerCustomerId] ?? '—',
            },
            {
              key: 'wh',
              header: 'Warehouse',
              hideOnMobile: true,
              cell: (r) => warehouses[r.warehouseId] ?? '—',
            },
            {
              key: 'b',
              header: 'Batch / serial',
              cell: (r) => [r.batchLot, r.serialNumber].filter(Boolean).join(' · ') || '—',
            },
            {
              key: 'e',
              header: 'Expiry',
              cell: (r) => (
                <span className="inline-flex items-center gap-2">
                  {d(r.expiryDate?.slice(0, 10))} {expiryBadge(r.expiryDate, r.isExpired)}
                </span>
              ),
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
            {
              key: 'oh',
              header: 'On hand',
              cell: (r) => (
                <span className="font-semibold">{formatSplit(Number(r.physicalOnHand), levelsFor(r))}</span>
              ),
            },
            {
              key: 'fr',
              header: 'Free',
              align: 'right',
              hideOnMobile: true,
              cell: (r) => formatSplit(Number(r.availableQuantity), levelsFor(r)),
            },
          ]}
        />
      )}
      <p className="px-5 py-3 text-caption text-fg-muted">
        The server keeps stock in each item&apos;s base unit; pallets and cases are worked out from the
        item&apos;s pack levels. Production date and origin per batch will show once the server stores them
        (BE-171, BE-172).
      </p>
    </ListPage>
  );
}
