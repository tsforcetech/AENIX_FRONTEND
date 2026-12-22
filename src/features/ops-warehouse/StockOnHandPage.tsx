import { Link } from '@tanstack/react-router';
import { Boxes, CalendarClock, Layers, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { KpiCard } from '@/shared/ui/KpiCard';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { onHandText } from './ItemsPage';
import { useBalances, useItems, useLots, useStockCan, type StockBalance } from './stock-api';
import { fmt, palletTotal, sumOf } from './stock-logic';
import { CONDITIONS, CUSTOMER, WAREHOUSE, words } from './wh-api';

interface ItemRow {
  productId: string;
  sku: string;
  description: string;
  ownerId: string;
  base: string;
  lines: StockBalance[];
  onHand: number;
  reserved: number;
  free: number;
  notUsable: number;
  pallets: number | null;
}

const condLabel = (c: string) => words(c.charAt(0) + c.slice(1).toLowerCase());
const notUsable = (b: StockBalance) =>
  (Number(b.heldQuantity) || 0) +
  (Number(b.damagedQuantity) || 0) +
  (Number(b.quarantinedQuantity) || 0) +
  (Number(b.expiredQuantity) || 0);

/**
 * Stock on hand (OP010, BE-169): per item from GET /stock/balances. Pallets, cases and pieces are the
 * server's (`displayQuantity`, `palletEquivalent`); the browser only adds up totals across lines.
 */
export function StockOnHandPage() {
  const can = useStockCan();
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [condition, setCondition] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<ItemRow>();
  const balances = useBalances({ customerId, warehouseId }, can.stock);
  const items = useItems(customerId, can.view);
  const nearExpiry = useLots({ customerId, warehouseId, expiringWithinDays: '30', pageSize: 1 }, can.stock);
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const products = useMemo(() => new Map((items.data ?? []).map((p) => [p.id, p])), [items.data]);

  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    const m = new Map<string, ItemRow>();
    for (const b of balances.data ?? []) {
      if (condition && b.conditionCode !== condition) continue;
      if (Number(b.physicalOnHand) === 0) continue;
      const p = products.get(b.productId);
      const r = m.get(b.productId) ?? {
        productId: b.productId,
        sku: p?.customerSku ?? '—',
        description: p?.description ?? '',
        ownerId: b.stockOwnerCustomerId,
        base: b.baseUomCode,
        lines: [],
        onHand: 0,
        reserved: 0,
        free: 0,
        notUsable: 0,
        pallets: null,
      };
      r.lines.push(b);
      m.set(b.productId, r);
    }
    return [...m.values()]
      .map((r) => ({
        ...r,
        onHand: sumOf(r.lines, (x) => x.physicalOnHand),
        reserved: sumOf(r.lines, (x) => x.reservedQuantity),
        free: sumOf(r.lines, (x) => x.availableQuantity),
        notUsable: r.lines.reduce((s, x) => s + notUsable(x), 0),
        pallets: palletTotal(r.lines),
      }))
      .filter((r) => !t || `${r.sku} ${r.description}`.toLowerCase().includes(t))
      .sort((a, b) => a.sku.localeCompare(b.sku));
  }, [balances.data, products, condition, search]);

  const pallets = palletTotal(rows.flatMap((r) => r.lines));

  if (!can.stock)
    return (
      <div>
        <PageHeader title="Stock on hand" />
        <StatusMessage kind="denied" title="You do not have permission to view stock" />
      </div>
    );
  return (
    <ListPage
      title="Stock on hand"
      description="What each customer has in store — in pallets, cases and pieces as the server counts them."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Stock on hand' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="SKU or description…"
      actions={
        <span className="flex flex-wrap gap-4">
          <Link to="/ops/warehouse/lots" className="text-body-s font-medium text-brand hover:underline">
            Lots &amp; expiry
          </Link>
          <Link to="/ops/warehouse/items" className="text-body-s font-medium text-brand hover:underline">
            Items
          </Link>
        </span>
      }
      filterCount={[customerId, warehouseId, condition].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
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
          <PickField
            label="Condition"
            options={[
              { value: '', label: 'All conditions' },
              ...CONDITIONS.map((c) => ({ value: c, label: condLabel(c) })),
            ]}
            value={condition}
            onChange={setCondition}
          />
        </>
      }
    >
      <div className="grid gap-4 px-5 pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Items in stock"
          value={balances.data ? rows.length : '—'}
          icon={<Boxes aria-hidden="true" />}
        />
        <KpiCard
          label="Pallets (where items have a pallet level)"
          value={balances.data ? (pallets == null ? '—' : fmt(pallets)) : '—'}
          icon={<Layers aria-hidden="true" />}
        />
        <KpiCard
          label="Lots expiring in 30 days"
          value={nearExpiry.data ? fmt(nearExpiry.data.totalCount) : '—'}
          icon={<CalendarClock aria-hidden="true" />}
        />
        <KpiCard
          label="Items with stock not usable"
          value={balances.data ? rows.filter((r) => r.notUsable > 0).length : '—'}
          icon={<ShieldAlert aria-hidden="true" />}
        />
      </div>
      {balances.error ? <ErrorNote error={balances.error} /> : null}
      <DataTable
        caption="Stock on hand by item"
        exportName="Stock on hand by item"
        rows={rows}
        loading={balances.isPending}
        rowKey={(r) => r.productId}
        onRowClick={setOpen}
        rowLabel={(r) => `Open stock of ${r.sku}`}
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
            cell: (r) => <span className="font-semibold">{onHandText(r.lines, r.base)}</span>,
          },
          {
            key: 'base',
            header: 'In base unit',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => `${fmt(r.onHand)} ${r.base}`,
          },
          {
            key: 'plt',
            header: 'Pallets',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => (r.pallets == null ? '—' : fmt(r.pallets)),
          },
          {
            key: 'rs',
            header: 'Reserved',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => `${fmt(r.reserved)} ${r.base}`,
          },
          { key: 'fr', header: 'Free', align: 'right', cell: (r) => `${fmt(r.free)} ${r.base}` },
          {
            key: 'rx',
            header: 'Not usable',
            align: 'right',
            hideOnMobile: true,
            cell: (r) =>
              r.notUsable ? <span className="text-warning">{`${fmt(r.notUsable)} ${r.base}`}</span> : '—',
          },
        ]}
      />
      <p className="px-5 py-3 text-caption text-fg-muted">
        Pallets, cases and pieces come from the server for each stock line. An item held in several lines
        shows its total in the base unit; open it to see each line, or see{' '}
        <Link to="/ops/warehouse/lots" className="text-brand underline">
          lots &amp; expiry
        </Link>{' '}
        for batches, production dates and receipts.
      </p>
      {open ? (
        <Dialog open onClose={() => setOpen(undefined)} size="lg" title={`${open.sku} — stock lines`}>
          <DataTable
            caption={`Stock lines of ${open.sku}`}
            rows={open.lines}
            rowKey={(r) => r.stockIdentityId}
            columns={[
              { key: 'w', header: 'Warehouse', cell: (r) => warehouses[r.warehouseId] ?? '—' },
              {
                key: 'c',
                header: 'Condition',
                cell: (r) => (
                  <Badge tone={r.conditionCode === 'GOOD' ? 'success' : 'warning'}>
                    {condLabel(r.conditionCode)}
                  </Badge>
                ),
              },
              {
                key: 'q',
                header: 'On hand',
                cell: (r) => r.displayQuantity || `${fmt(r.physicalOnHand)} ${r.baseUomCode}`,
              },
              {
                key: 'p',
                header: 'Pallets',
                align: 'right',
                cell: (r) => (r.palletEquivalent == null ? '—' : fmt(r.palletEquivalent)),
              },
              {
                key: 'f',
                header: 'Free',
                align: 'right',
                cell: (r) => `${fmt(r.availableQuantity)} ${r.baseUomCode}`,
              },
            ]}
          />
        </Dialog>
      ) : null}
    </ListPage>
  );
}
