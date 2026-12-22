import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable } from '@/shared/ui/DataTable';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { ActionDialog, d, dt, type ActionSpec } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { PALLET_STATUSES, useStockCan, type Pallet } from './stock-api';
import { fmt } from './stock-logic';
import { CUSTOMER, WAREHOUSE, WH, useWhGet, useWhWrite, whTone, withQuery, words } from './wh-api';

/**
 * Pallets / LPNs (BE-174): GET /pallets, register with POST /pallets. Pallets are also created when a
 * goods receipt is verified with a pallet split.
 */
export function PalletsPage() {
  const can = useStockCan();
  const write = useWhWrite();
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<ActionSpec>();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const q = useWhGet<Pallet[]>(
    withQuery(`${WH}/pallets`, {
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
      status: status || undefined,
      search: search.trim() || undefined,
    }),
    can.stock,
  );
  if (!can.stock)
    return (
      <div>
        <PageHeader title="Pallets" />
        <StatusMessage kind="denied" title="You do not have permission to view stock" />
      </div>
    );
  const register = () =>
    setAction({
      title: 'Register pallet',
      description: 'Add a pallet (LPN) before it is received, e.g. to label it in advance.',
      schema: 'RegisterPalletRequest',
      include: ['customerId', 'warehouseId', 'palletCode', 'storageUnitBarcode', 'palletType', 'remarks'],
      required: ['customerId', 'warehouseId', 'palletCode'],
      lookups: { customerId: CUSTOMER, warehouseId: WAREHOUSE },
      initial: { customerId, warehouseId, palletType: 'Standard' },
      labels: { palletCode: 'Pallet code (LPN)', storageUnitBarcode: 'Barcode on the label' },
      path: `${WH}/pallets`,
      submitLabel: 'Register pallet',
      done: 'Pallet registered',
    });
  return (
    <ListPage
      title="Pallets"
      description="Pallets and licence plates (LPNs) — where each one is and which lot it carries."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Pallets' }]}
      newLabel="Register pallet"
      onNew={can.registerPallet ? register : undefined}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Pallet code or barcode…"
      actions={
        <Link to="/ops/warehouse/lots" className="text-body-s font-medium text-brand hover:underline">
          Lots &amp; expiry
        </Link>
      }
      filterCount={[customerId, warehouseId, status].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
        setStatus('');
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
            label="Status"
            options={[
              { value: '', label: 'Any status' },
              ...PALLET_STATUSES.map((s) => ({ value: s, label: words(s) })),
            ]}
            value={status}
            onChange={setStatus}
          />
        </>
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Pallets"
        exportName="Pallets"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle="No pallets"
        emptyDescription="Pallets appear here when they are registered or split out on a goods receipt."
        columns={[
          { key: 'c', header: 'Pallet', cell: (r) => <span className="font-medium">{r.palletCode}</span> },
          { key: 'bc', header: 'Barcode', hideOnMobile: true, cell: (r) => d(r.storageUnitBarcode) },
          { key: 'o', header: 'Owner', hideOnMobile: true, cell: (r) => customers[r.customerId] ?? '—' },
          {
            key: 'w',
            header: 'Warehouse',
            hideOnMobile: true,
            cell: (r) => warehouses[r.warehouseId] ?? '—',
          },
          { key: 't', header: 'Type', hideOnMobile: true, cell: (r) => words(r.palletType) },
          {
            key: 's',
            header: 'Status',
            cell: (r) => <Badge tone={whTone(r.status)}>{words(r.status)}</Badge>,
          },
          {
            key: 'g',
            header: 'From GRN',
            hideOnMobile: true,
            cell: (r) =>
              r.sourceGrnId ? (
                <Link
                  to="/ops/warehouse/grns/$id"
                  params={{ id: r.sourceGrnId }}
                  className="text-brand underline"
                >
                  Open GRN
                </Link>
              ) : (
                '—'
              ),
          },
          {
            key: 'wt',
            header: 'Gross kg · CBM',
            align: 'right',
            hideOnMobile: true,
            cell: (r) => `${fmt(r.grossWeightKg)} · ${fmt(r.volumeCbm)}`,
          },
          { key: 'at', header: 'Added', hideOnMobile: true, cell: (r) => dt(r.createdAtUtc) },
        ]}
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </ListPage>
  );
}
