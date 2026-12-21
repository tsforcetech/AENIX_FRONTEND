import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { formatDate } from '@/shared/utils/format';
import {
  asList,
  exceptionLabel,
  type DamageReport,
  type PeriodRow,
} from '@/features/ops-warehouse/delta-api';
import { monthOptions, periodColumns, periodKey, yearOptions } from '@/features/ops-warehouse/WhReportsPages';
import { qty } from '@/features/ops-warehouse/wh-api';
import {
  PORTAL,
  PP,
  qs,
  usePortalCan,
  usePortalDownload,
  usePortalGet,
  type Paged,
  type StockItem,
} from './portal-api';
import { PortalError, PortalPage } from './portal-ui';

const K = 'customer' as const;
const C = `${PORTAL}/customer`;

/** Warehouses the customer has stock in (the only warehouse source a portal user has). */
function useStockWarehouses(enabled: boolean) {
  const all = usePortalGet<Paged<StockItem>>(
    `${C}/warehouse/stock${qs({ page: 1, pageSize: 100 })}`,
    enabled,
  );
  return useMemo(() => {
    const m = new Map<string, string>();
    for (const s of all.data?.items ?? []) m.set(s.warehouseId, s.warehouseName);
    return [...m].map(([value, label]) => ({ value, label }));
  }, [all.data]);
}

const firstOfMonth = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), 1)).toISOString().slice(0, 10);
};

/** BE-183 customer view: period stock statement and export (server scopes to the signed-in customer). */
export function CustomerPeriodStatementPage() {
  const can = usePortalCan();
  const toast = useToast();
  const dl = usePortalDownload();
  const allowed = can(PP.c.warehouseView);
  const warehouses = useStockWarehouses(allowed);
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [warehouseId, setWarehouseId] = useState('');
  const valid = !!from && !!to && from <= to;
  const params = { fromDate: from, toDate: to, warehouseId: warehouseId || undefined };
  const q = usePortalGet<PeriodRow[] | PeriodRow>(
    `${C}/warehouse/period-statement${qs(params)}`,
    allowed && valid,
  );
  const rows = asList(q.data);
  const download = (format: 'XLSX' | 'CSV') =>
    dl.mutate(
      {
        path: `${C}/warehouse/period-statement/export`,
        query: { fromDate: from, toDate: to, format, ...(warehouseId ? { warehouseId } : {}) },
        fallbackName: `stock-statement-${from}-${to}.${format.toLowerCase()}`,
      },
      {
        onSuccess: () => toast({ title: 'Stock statement downloaded' }),
        onError: () => toast({ title: 'The stock statement could not be downloaded. Try again later.' }),
      },
    );
  return (
    <PortalPage
      kind={K}
      title="Stock statement"
      description="Opening stock, goods received and released, and closing stock for a period."
      perm={PP.c.warehouseView}
      what="your stock statement"
      actions={
        <>
          <Button
            variant="secondary"
            icon={<Download />}
            busy={dl.isPending}
            disabled={!valid}
            onClick={() => download('XLSX')}
          >
            Excel
          </Button>
          <Button
            variant="secondary"
            icon={<Download />}
            busy={dl.isPending}
            disabled={!valid}
            onClick={() => download('CSV')}
          >
            CSV
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="From"
          type="date"
          className="w-44"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <TextField
          label="To"
          type="date"
          className="w-44"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        {warehouses.length > 1 ? (
          <SelectField
            label="Warehouse"
            className="w-56"
            placeholder="All warehouses"
            options={warehouses}
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          />
        ) : null}
      </div>
      {!valid ? <p className="text-body-s text-danger">The period ends before it starts.</p> : null}
      {q.error ? <PortalError error={q.error} /> : null}
      <Card>
        <DataTable<PeriodRow>
          caption="Stock statement"
          rows={valid ? rows : []}
          loading={valid && q.isPending}
          rowKey={periodKey}
          emptyTitle="No stock movements in this period"
          columns={periodColumns(false)}
        />
      </Card>
    </PortalPage>
  );
}

/** BE-179 customer view: monthly damage report for the signed-in customer's goods. */
export function CustomerDamageReportPage() {
  const can = usePortalCan();
  const allowed = can(PP.c.warehouseView);
  const warehouses = useStockWarehouses(allowed);
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [warehouseId, setWarehouseId] = useState('');
  const q = usePortalGet<DamageReport>(
    `${C}/warehouse/damage-report${qs({ year, month, warehouseId: warehouseId || undefined })}`,
    allowed,
  );
  const r = q.data;
  return (
    <PortalPage
      kind={K}
      title="Damage report"
      description="Damage and handling exceptions found when your goods were received."
      perm={PP.c.warehouseView}
      what="your damage report"
    >
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label="Month"
          className="w-40"
          options={monthOptions}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
        <SelectField
          label="Year"
          className="w-28"
          options={yearOptions()}
          value={year}
          onChange={(e) => setYear(e.target.value)}
        />
        {warehouses.length > 1 ? (
          <SelectField
            label="Warehouse"
            className="w-56"
            placeholder="All warehouses"
            options={warehouses}
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          />
        ) : null}
      </div>
      {q.error ? <PortalError error={q.error} /> : null}
      <Card>
        <DataTable
          caption="Damage by type"
          exportName="Damage by type"
          rows={r?.summaryByType}
          loading={q.isPending}
          rowKey={(x) => `${x.warehouseId}|${x.exceptionType}|${x.uomCode}`}
          emptyTitle="No damage recorded this month"
          columns={[
            {
              key: 't',
              header: 'Exception',
              cell: (x) => <span className="font-medium">{exceptionLabel(x.exceptionType)}</span>,
            },
            { key: 'w', header: 'Warehouse', cell: (x) => x.warehouseName },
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
            { key: 'd', header: 'Received', cell: (x) => formatDate(x.receiptDateUtc) },
            { key: 'g', header: 'Receipt', cell: (x) => <Badge tone="neutral">{x.grnNumber}</Badge> },
            { key: 't', header: 'Exception', cell: (x) => exceptionLabel(x.exceptionType) },
            { key: 'q', header: 'Quantity', align: 'right', cell: (x) => `${qty(x.quantity)} ${x.uomCode}` },
            { key: 'r', header: 'Reason', hideOnMobile: true, cell: (x) => x.reason || '—' },
          ]}
        />
      </Card>
    </PortalPage>
  );
}
