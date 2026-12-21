import { Link } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { getBlob } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { KpiCard } from '@/shared/ui/KpiCard';
import { ListPage } from '@/shared/ui/ListPage';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { saveBlob } from '@/features/documents/files';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, dt } from '@/features/ops-shared/ops-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import {
  asList,
  billingState,
  exceptionLabel,
  periodRowBalanced,
  type DamageReport,
  type PeriodRow,
} from './delta-api';
import { useCan } from './WhCommon';
import { CUSTOMER, WAREHOUSE, WH, qty, useWhGet, withQuery, words } from './wh-api';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const monthOptions = MONTHS.map((m, i) => ({ value: String(i + 1), label: m }));
export const yearOptions = (now = new Date()) =>
  Array.from({ length: 5 }, (_, i) => String(now.getFullYear() - i)).map((y) => ({ value: y, label: y }));

const firstOfMonth = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), 1)).toISOString().slice(0, 10);
};
const today = () => new Date().toISOString().slice(0, 10);

/** BE-179: monthly damage report (GET /reports/monthly-damage; inbound_view). Read-only. */
export function DamageReportPage() {
  const can = useCan();
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const allowed = can('inbound_view');
  const q = useWhGet<DamageReport>(
    withQuery(`${WH}/reports/monthly-damage`, {
      year,
      month,
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
    }),
    allowed,
  );
  const r = q.data;
  return (
    <ListPage
      title="Damage report"
      description="Receiving exceptions recorded in a month: damaged pallets, cartons and units, re-palletisation and more."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Damage report' }]}
      exportName={`Damage report ${year}-${month.padStart(2, '0')}`}
      filterCount={[customerId, warehouseId].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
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
        </>
      }
      actions={
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-36">
            <PickField label="Month" required options={monthOptions} value={month} onChange={setMonth} />
          </div>
          <div className="w-28">
            <PickField label="Year" required options={yearOptions()} value={year} onChange={setYear} />
          </div>
        </div>
      }
    >
      {!allowed ? (
        <StatusMessage kind="denied" title="You do not have permission to see the damage report" />
      ) : (
        <div className="space-y-5">
          {q.error ? <ErrorNote error={q.error} /> : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard label="Exceptions" value={r ? r.receiptDetails.length : '—'} />
            <KpiCard
              label="Exception types"
              value={r ? new Set(r.summaryByType.map((x) => x.exceptionType)).size : '—'}
            />
            <KpiCard
              label="Receipts affected"
              value={r ? new Set(r.receiptDetails.map((x) => x.grnId)).size : '—'}
            />
          </div>
          <Card>
            <DataTable
              caption="Damage by type"
              exportName="Damage by type"
              rows={r?.summaryByType}
              loading={q.isPending}
              rowKey={(x) => `${x.customerId}|${x.warehouseId}|${x.exceptionType}|${x.uomCode}`}
              emptyTitle="No damage recorded this month"
              columns={[
                {
                  key: 't',
                  header: 'Exception',
                  cell: (x) => <span className="font-medium">{exceptionLabel(x.exceptionType)}</span>,
                },
                { key: 'c', header: 'Customer', cell: (x) => x.customerName || x.customerCode },
                { key: 'w', header: 'Warehouse', hideOnMobile: true, cell: (x) => x.warehouseName },
                { key: 'n', header: 'Times', align: 'right', cell: (x) => qty(x.occurrenceCount) },
                {
                  key: 'q',
                  header: 'Quantity',
                  align: 'right',
                  cell: (x) => `${qty(x.totalAffectedQuantity)} ${x.uomCode}`,
                },
              ]}
            />
          </Card>
          <Card>
            <DataTable
              caption="Damage by receipt"
              exportName="Damage by receipt"
              rows={r?.receiptDetails}
              loading={q.isPending}
              rowKey={(x) => x.exceptionId}
              emptyTitle="No receipts with damage"
              columns={[
                { key: 'd', header: 'Received', cell: (x) => dt(x.receiptDateUtc) },
                {
                  key: 'g',
                  header: 'GRN',
                  cell: (x) => (
                    <Link
                      to="/ops/warehouse/grns/$id"
                      params={{ id: x.grnId }}
                      className="font-medium text-brand underline"
                    >
                      {x.grnNumber}
                    </Link>
                  ),
                },
                { key: 't', header: 'Exception', cell: (x) => exceptionLabel(x.exceptionType) },
                {
                  key: 'q',
                  header: 'Quantity',
                  align: 'right',
                  cell: (x) => `${qty(x.quantity)} ${x.uomCode}`,
                },
                { key: 'r', header: 'Reason', hideOnMobile: true, cell: (x) => d(x.reason) },
                {
                  key: 'b',
                  header: 'Billing',
                  cell: (x) => {
                    const s = billingState(x.billingEligibilityStatus);
                    return <Badge tone={s.tone}>{s.label}</Badge>;
                  },
                },
              ]}
            />
          </Card>
        </div>
      )}
    </ListPage>
  );
}

/** Downloads a server export (XLSX/CSV) and saves it under the server's file name. */
export function useExportDownload() {
  const toast = useToast();
  return useMutation({
    mutationFn: async (v: { path: string; query: Record<string, string | undefined>; fallback: string }) => {
      const f = await getBlob(v.path, { query: v.query });
      saveBlob(f.blob, f.fileName ?? v.fallback);
    },
    onSuccess: () => toast({ title: 'Download started' }),
  });
}

/** Columns of a period stock statement (shared by staff and customer portal screens). */
export function periodColumns(showOwner: boolean) {
  return [
    {
      key: 'sku',
      header: 'Item',
      cell: (r: PeriodRow) => (
        <div>
          <span className="font-medium">{r.customerSku}</span>
          <span className="block text-caption text-fg-muted">{r.description}</span>
        </div>
      ),
    },
    ...(showOwner
      ? [
          {
            key: 'c',
            header: 'Customer',
            hideOnMobile: true,
            cell: (r: PeriodRow) => r.customerName || r.customerCode,
          },
        ]
      : []),
    { key: 'w', header: 'Warehouse', hideOnMobile: true, cell: (r: PeriodRow) => r.warehouseName },
    {
      key: 'b',
      header: 'Batch · expiry',
      hideOnMobile: true,
      cell: (r: PeriodRow) => `${d(r.batchLot)} · ${d(r.expiryDate)}`,
    },
    { key: 'cn', header: 'Condition', hideOnMobile: true, cell: (r: PeriodRow) => words(r.conditionCode) },
    { key: 'o', header: 'Opening', align: 'right' as const, cell: (r: PeriodRow) => qty(r.openingQuantity) },
    {
      key: 'in',
      header: 'Received',
      align: 'right' as const,
      cell: (r: PeriodRow) => qty(r.receivedQuantity),
    },
    {
      key: 'out',
      header: 'Released',
      align: 'right' as const,
      cell: (r: PeriodRow) => qty(r.releasedQuantity),
    },
    {
      key: 'tr',
      header: 'Transfers',
      align: 'right' as const,
      hideOnMobile: true,
      cell: (r: PeriodRow) => qty(r.transferNetQuantity),
    },
    {
      key: 'adj',
      header: 'Adjustments',
      align: 'right' as const,
      hideOnMobile: true,
      cell: (r: PeriodRow) => qty(r.adjustmentNetQuantity),
    },
    {
      key: 'cl',
      header: 'Closing',
      align: 'right' as const,
      cell: (r: PeriodRow) => (
        <div>
          <span className="font-semibold">{`${qty(r.closingQuantity)} ${r.baseUomCode}`}</span>
          {r.closingDisplayQuantity ? (
            <span className="block text-caption text-fg-muted">{r.closingDisplayQuantity}</span>
          ) : null}
          {!periodRowBalanced(r) ? <Badge tone="danger">Does not add up</Badge> : null}
        </div>
      ),
    },
  ];
}

export const periodKey = (r: PeriodRow) =>
  [r.customerId, r.warehouseId, r.productId, r.batchLot, r.expiryDate, r.conditionCode].join('|');

/** BE-183: period stock statement and export (GET /stock/period-statement[/export]; stock_inquiry). */
export function PeriodStatementPage() {
  const can = useCan();
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [batchLot, setBatchLot] = useState('');
  const allowed = can('stock_inquiry');
  const valid = !!from && !!to && from <= to;
  const query = {
    fromDate: from,
    toDate: to,
    customerId: customerId || undefined,
    warehouseId: warehouseId || undefined,
    batchLot: batchLot.trim() || undefined,
  };
  const q = useWhGet<PeriodRow[] | PeriodRow>(
    withQuery(`${WH}/stock/period-statement`, query),
    allowed && valid,
  );
  const rows = asList(q.data);
  const dl = useExportDownload();
  const exportAs = (format: 'XLSX' | 'CSV') =>
    dl.mutate({
      path: `${WH}/stock/period-statement/export`,
      query: { ...query, format },
      fallback: `stock-statement-${from}-${to}.${format.toLowerCase()}`,
    });
  return (
    <ListPage
      title="Stock statement"
      description="Opening stock, goods received and released, transfers, adjustments and closing stock for a period. Every line is reconciled to the stock movements by the server."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Stock statement' }]}
      filterCount={[customerId, warehouseId, batchLot].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setWarehouseId('');
        setBatchLot('');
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
          <TextField label="Batch / lot" value={batchLot} onChange={(e) => setBatchLot(e.target.value)} />
        </>
      }
      actions={
        allowed ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="w-40">
              <TextField label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <Button
              variant="secondary"
              icon={<Download />}
              busy={dl.isPending}
              disabled={!valid}
              onClick={() => exportAs('XLSX')}
            >
              Excel
            </Button>
            <Button
              variant="secondary"
              icon={<Download />}
              busy={dl.isPending}
              disabled={!valid}
              onClick={() => exportAs('CSV')}
            >
              CSV
            </Button>
          </div>
        ) : null
      }
    >
      {!allowed ? (
        <StatusMessage kind="denied" title="You do not have permission to see stock statements" />
      ) : (
        <>
          {!valid ? (
            <p className="px-5 py-3 text-body-s text-danger">The period ends before it starts.</p>
          ) : null}
          {q.error ? <ErrorNote error={q.error} /> : null}
          {dl.error ? <ErrorNote error={dl.error} /> : null}
          <DataTable<PeriodRow>
            caption="Stock statement"
            rows={valid ? rows : []}
            loading={valid && q.isPending}
            rowKey={periodKey}
            emptyTitle="No stock movements in this period"
            columns={periodColumns(true)}
          />
        </>
      )}
    </ListPage>
  );
}
