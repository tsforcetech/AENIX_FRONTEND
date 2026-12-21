import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { KpiCard } from '@/shared/ui/KpiCard';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, dt, type Row } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { hasPermission } from '@/shared/permissions/permissions';
import { useSession } from '@/shared/auth/session';
import {
  CLASSIFICATIONS,
  classification,
  partyLabel,
  reconIssues,
  type ReconDetail,
  type ReconRun,
} from './delta-api';
import { DocFrame, StatusBadge, useCan } from './WhCommon';
import { CUSTOMER, WAREHOUSE, WH, qty, useWhGet, useWhWrite, withQuery } from './wh-api';

const IMPORT_STAGE = 'operations.imports.stage';

/**
 * BE-182: vendor / customer stock statements compared with our stock. Statements are imported through the
 * shared import centre (stage → check → confirm creates a reconciliation run). The comparison never
 * changes stock: differences go to a draft stock count, adjusted only through the normal approval flow.
 */
export function ReconciliationsPage() {
  const can = useCan();
  const { principal } = useSession();
  const navigate = useNavigate();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [party, setParty] = useState('');
  const [threeWay, setThreeWay] = useState(false);
  const allowed = can('stock_inquiry');
  const q = useWhGet<ReconRun[]>(
    withQuery(`${WH}/stock-reconciliations`, {
      customerId: customerId || undefined,
      warehouseId: warehouseId || undefined,
      partyType: party || undefined,
    }),
    allowed,
  );
  const canImport = hasPermission(principal, IMPORT_STAGE);
  return (
    <ListPage
      title="Stock reconciliation"
      description="Compare a vendor's or customer's stock statement with our stock, line by line. Nothing in stock is changed by a comparison."
      crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: 'Stock reconciliation' }]}
      views={[
        { value: '', label: 'All comparisons' },
        { value: 'Vendor', label: 'Vendor statements' },
        { value: 'Customer', label: 'Customer statements' },
        { value: 'ThreeWay', label: 'Three-way comparisons' },
      ]}
      view={party}
      onView={setParty}
      viewLabel="Statement"
      newItems={[
        ...(canImport
          ? [
              {
                label: 'Import vendor statement',
                onSelect: () =>
                  void navigate({ to: '/imports/new', search: { type: 'VendorStockStatement' } as never }),
              },
              {
                label: 'Import customer statement',
                onSelect: () =>
                  void navigate({ to: '/imports/new', search: { type: 'CustomerStockStatement' } as never }),
              },
            ]
          : []),
        ...(allowed ? [{ label: 'Three-way comparison', onSelect: () => setThreeWay(true) }] : []),
      ]}
      exportName="Stock reconciliations"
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
    >
      {!allowed ? (
        <StatusMessage kind="denied" title="You do not have permission to see stock reconciliations" />
      ) : (
        <>
          {q.error ? <ErrorNote error={q.error} /> : null}
          <DataTable<ReconRun>
            caption="Stock reconciliations"
            exportName="Stock reconciliations"
            rows={q.data}
            loading={q.isPending}
            rowKey={(r) => r.id}
            onRowClick={(r) =>
              void navigate({ to: '/ops/warehouse/reconciliations/$id', params: { id: r.id } })
            }
            emptyTitle="No comparisons yet"
            emptyDescription="Import a vendor or customer stock statement to compare it with our stock."
            columns={[
              {
                key: 'n',
                header: 'Number',
                cell: (r) => <span className="font-medium">{r.reconciliationNumber}</span>,
              },
              { key: 'p', header: 'Statement', cell: (r) => partyLabel(r.partyType) },
              { key: 'c', header: 'Customer', cell: (r) => customers[r.customerId] ?? '—' },
              {
                key: 'w',
                header: 'Warehouse',
                hideOnMobile: true,
                cell: (r) => warehouses[r.warehouseId] ?? '—',
              },
              { key: 'a', header: 'As at', hideOnMobile: true, cell: (r) => dt(r.snapshotAsOfUtc) },
              { key: 'm', header: 'Matched', align: 'right', cell: (r) => qty(r.matchedCount) },
              {
                key: 'i',
                header: 'Differences',
                align: 'right',
                cell: (r) =>
                  reconIssues(r) ? (
                    <Badge tone="warning">{qty(reconIssues(r))}</Badge>
                  ) : (
                    <Badge tone="success">None</Badge>
                  ),
              },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
            ]}
          />
        </>
      )}
      {threeWay ? <ThreeWayDialog runs={q.data ?? []} onClose={() => setThreeWay(false)} /> : null}
    </ListPage>
  );
}

/** POST /stock-reconciliations/three-way: our stock vs a vendor run vs a customer run. */
function ThreeWayDialog({ runs, onClose }: { runs: ReconRun[]; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const [customerId, setCustomerId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [vendorRunId, setVendorRunId] = useState('');
  const [customerRunId, setCustomerRunId] = useState('');
  const [asOf, setAsOf] = useState('');
  const [problem, setProblem] = useState<string>();
  const scoped = runs.filter(
    (r) => (!customerId || r.customerId === customerId) && (!warehouseId || r.warehouseId === warehouseId),
  );
  const opts = (party: string) =>
    scoped
      .filter((r) => r.partyType === party)
      .map((r) => ({ value: r.id, label: `${r.reconciliationNumber} · ${dt(r.snapshotAsOfUtc)}` }));
  return (
    <Dialog
      open
      onClose={onClose}
      title="Three-way comparison"
      description="Our stock against the vendor's and the customer's statements, side by side. Stock is not changed."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!customerId || !warehouseId) return setProblem('Choose the customer and the warehouse.');
          if (!vendorRunId && !customerRunId) return setProblem('Choose at least one statement to compare.');
          setProblem(undefined);
          write.mutate(
            {
              method: 'post',
              path: `${WH}/stock-reconciliations/three-way`,
              body: {
                customerId,
                warehouseId,
                vendorRunId: vendorRunId || null,
                customerRunId: customerRunId || null,
                asOfUtc: asOf ? new Date(asOf).toISOString() : null,
              },
            },
            {
              onSuccess: (r) => {
                toast({ title: 'Comparison ready' });
                onClose();
                const id = ((r as Row | undefined)?.header as Row | undefined)?.id;
                if (typeof id === 'string')
                  void navigate({ to: '/ops/warehouse/reconciliations/$id', params: { id } });
              },
            },
          );
        }}
      >
        <LookupPick label="Customer" required spec={CUSTOMER} value={customerId} onChange={setCustomerId} />
        <LookupPick
          label="Warehouse"
          required
          spec={WAREHOUSE}
          value={warehouseId}
          onChange={setWarehouseId}
        />
        <PickField
          label="Vendor statement"
          options={[{ value: '', label: 'None' }, ...opts('Vendor')]}
          value={vendorRunId}
          onChange={setVendorRunId}
        />
        <PickField
          label="Customer statement"
          options={[{ value: '', label: 'None' }, ...opts('Customer')]}
          value={customerRunId}
          onChange={setCustomerRunId}
        />
        <TextField
          label="Compare as at (optional)"
          type="datetime-local"
          value={asOf}
          onChange={(e) => setAsOf(e.target.value)}
        />
        {problem ? <p className="text-body-s text-danger">{problem}</p> : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            Compare
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** /ops/warehouse/reconciliations/$id — run header, classified lines, draft stock count hand-off. */
export function ReconciliationPage() {
  const { id } = useParams({ strict: false });
  const can = useCan();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const q = useWhGet<ReconDetail>(
    `${WH}/stock-reconciliations/${encodeURIComponent(String(id ?? ''))}`,
    !!id,
  );
  const [only, setOnly] = useState('');
  const [count, setCount] = useState(false);
  return (
    <DocFrame q={q} what="Stock reconciliation">
      {(r) => (
        <ReconBody
          r={r}
          only={only}
          setOnly={setOnly}
          count={count}
          setCount={setCount}
          can={can}
          customers={customers}
          warehouses={warehouses}
        />
      )}
    </DocFrame>
  );
}

function ReconBody({
  r,
  only,
  setOnly,
  count,
  setCount,
  can,
  customers,
  warehouses,
}: {
  r: ReconDetail;
  only: string;
  setOnly: (v: string) => void;
  count: boolean;
  setCount: (v: boolean) => void;
  can: (p: string) => boolean;
  customers: Record<string, string>;
  warehouses: Record<string, string>;
}) {
  const h = r.header;
  const lines = useMemo(() => r.lines.filter((l) => !only || l.classification === only), [r.lines, only]);
  const vendor = h.partyType !== 'Customer';
  const customer = h.partyType !== 'Vendor';
  return (
    <>
      <PageHeader
        title={`Reconciliation ${h.reconciliationNumber}`}
        description={`${partyLabel(h.partyType)} · ${customers[h.customerId] ?? 'customer'} · ${warehouses[h.warehouseId] ?? 'warehouse'}`}
        crumbs={[
          { label: 'Warehouse', to: '/ops/warehouse' },
          { label: 'Stock reconciliation', to: '/ops/warehouse/reconciliations' },
          { label: h.reconciliationNumber },
        ]}
        meta={<StatusBadge s={h.status} />}
        actions={
          h.linkedStockCountId ? (
            <Link
              to="/ops/warehouse/stock-counts/$id"
              params={{ id: h.linkedStockCountId }}
              className="text-brand underline"
            >
              Open stock count
            </Link>
          ) : reconIssues(h) && can('stock_count') ? (
            <Button onClick={() => setCount(true)}>Create stock count</Button>
          ) : null
        }
      />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Matched" value={qty(h.matchedCount)} />
        <KpiCard label="Short" value={qty(h.shortageCount)} />
        <KpiCard label="Excess" value={qty(h.excessCount)} />
        <KpiCard label="Condition differs" value={qty(h.statusMismatchCount)} />
        <KpiCard label="Not in our stock" value={qty(h.missingInternalCount)} />
        <KpiCard label="Not on statement" value={qty(h.missingExternalCount)} />
      </div>
      <Card>
        <DescriptionList
          columns={3}
          items={[
            { label: 'Stock compared as at', value: dt(h.snapshotAsOfUtc) },
            { label: 'Statement file', value: d(h.sourceFileName) },
            { label: 'Compared on', value: dt(h.createdAtUtc) },
          ]}
        />
      </Card>
      <Card>
        <ListPage
          level={2}
          framed={false}
          title="Lines"
          views={[
            { value: '', label: 'All lines' },
            ...Object.entries(CLASSIFICATIONS).map(([value, c]) => ({ value, label: c.label })),
          ]}
          view={only}
          onView={setOnly}
          viewLabel="Result"
          exportName={`Reconciliation ${h.reconciliationNumber}`}
        >
          <DataTable<Row>
            caption="Reconciliation lines"
            exportName={`Reconciliation ${h.reconciliationNumber}`}
            rows={lines}
            rowKey={(l) => String(l.id)}
            emptyTitle="No lines"
            columns={[
              {
                key: 'sku',
                header: 'SKU',
                cell: (l) => <span className="font-medium">{d(l.customerSku)}</span>,
              },
              {
                key: 'b',
                header: 'Batch · expiry',
                hideOnMobile: true,
                cell: (l) => `${d(l.batchLot)} · ${d(l.expiryDate)}`,
              },
              {
                key: 'in',
                header: 'Our stock',
                align: 'right',
                cell: (l) => `${qty(l.internalBaseQuantity)} ${d(l.baseUomCode)}`,
              },
              ...(vendor
                ? [
                    {
                      key: 'v',
                      header: 'Vendor says',
                      align: 'right' as const,
                      cell: (l: Row) => qty(l.vendorBaseQuantity),
                    },
                  ]
                : []),
              ...(customer
                ? [
                    {
                      key: 'c',
                      header: 'Customer says',
                      align: 'right' as const,
                      cell: (l: Row) => qty(l.customerBaseQuantity),
                    },
                  ]
                : []),
              {
                key: 'x',
                header: 'Difference',
                align: 'right',
                cell: (l) => (
                  <span
                    className={
                      Number(l.varianceQuantity) < 0
                        ? 'text-danger'
                        : Number(l.varianceQuantity) > 0
                          ? 'text-warning'
                          : ''
                    }
                  >
                    {qty(l.varianceQuantity)}
                  </span>
                ),
              },
              {
                key: 'r',
                header: 'Result',
                cell: (l) => {
                  const c = classification(l.classification);
                  return <Badge tone={c.tone}>{c.label}</Badge>;
                },
              },
              { key: 'n', header: 'Note', hideOnMobile: true, cell: (l) => d(l.notes) },
            ]}
          />
        </ListPage>
      </Card>
      {count ? <StockCountDialog run={h} onClose={() => setCount(false)} /> : null}
    </>
  );
}

/** POST /stock-reconciliations/{id}/create-stock-count — a draft count; stock changes only after it is reviewed. */
function StockCountDialog({ run, onClose }: { run: ReconRun; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const [notes, setNotes] = useState('');
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title="Create a stock count from this comparison?"
      description="Starts a draft stock count for the lines that differ. Stock is not adjusted until the count is reviewed and an adjustment is approved."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          write.mutate(
            {
              method: 'post',
              path: `${WH}/stock-reconciliations/${encodeURIComponent(run.id)}/create-stock-count`,
              body: { notes: notes.trim() || null },
            },
            {
              onSuccess: (r) => {
                toast({ title: 'Stock count created' });
                onClose();
                const id = ((r as Row | undefined)?.header as Row | undefined)?.id;
                if (typeof id === 'string')
                  void navigate({ to: '/ops/warehouse/stock-counts/$id', params: { id } });
              },
            },
          );
        }}
      >
        <TextareaField
          label="Notes (optional)"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            Create stock count
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Not now
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
