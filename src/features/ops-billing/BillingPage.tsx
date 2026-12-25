import { Link, useNavigate } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { ListChromeReset, ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import { useJobs } from '@/features/ops-jobs/jobs-api';
import {
  BILL,
  DIRECTIONS,
  ELIGIBILITY,
  SELECTABLE,
  availableAmt,
  availableQty,
  billTone,
  money,
  num,
  exceptionOpen,
  useBillCan,
  useBillGet,
  useBillWrite,
  withQuery,
  words,
  type Charge,
  type ChargePage,
  type BillingException,
  type LinkedInvoice,
  type PreparationList,
} from './billing-api';
import { linkedInvoiceSummary } from './billing-delta';
import { RowActions } from '@/shared/ui/RowActions';
import { PrepareDialog } from './PrepareDialog';
import { ReconciliationTab } from './ReconciliationTab';
import { AutomationRunsTab, useRunCan } from './AutomationRunsTab';

const CUSTOMER = { resource: 'customers', value: 'id' };
const VENDOR = { resource: 'vendors', value: 'id' };
const WAREHOUSE = { resource: 'warehouses', value: 'id' };
const PAGE = 25;

type Tab =
  | 'workbench'
  | 'obligations'
  | 'preparations'
  | 'history'
  | 'reconciliation'
  | 'contribution'
  | 'exceptions'
  | 'automation';

export const FinNote = () => (
  <p
    role="note"
    className="rounded-lg border border-border-subtle bg-surface-subtle p-3 text-body-s text-fg-muted"
  >
    Operational billing only: nothing here posts to the ledger or creates an invoice. Reserved charges are
    invoiced in Accounts once the accountant signs off posting rules (FIN-001). VAT is shown as “pending
    FIN-001” until then.
  </p>
);

export const StateBadge = ({ s }: { s: unknown }) =>
  s ? <Badge tone={billTone(s)}>{words(s)}</Badge> : null;

/** OP011 billing workbench — /ops/billing. */
export function BillingPage() {
  const can = useBillCan();
  const canRuns = useRunCan();
  const [tab, setTab] = useState<Tab>('workbench');
  if (!can('view'))
    return (
      <div>
        <PageHeader title="Billing workbench" />
        <StatusMessage kind="denied" title="You do not have permission to view billing" />
      </div>
    );
  const tabs: { value: Tab; label: string; show: boolean }[] = [
    { value: 'workbench', label: 'Unbilled charges', show: true },
    { value: 'obligations', label: 'Obligations & recurring', show: true },
    { value: 'preparations', label: 'Preparations', show: true },
    { value: 'history', label: 'History', show: can('history_view') },
    { value: 'reconciliation', label: 'Completed-job check', show: true },
    { value: 'contribution', label: 'Contribution', show: can('profitability_view') },
    { value: 'exceptions', label: 'Exceptions', show: can('exception_manage') },
    { value: 'automation', label: 'Automation runs', show: canRuns('view') },
  ];
  return (
    <ListPage
      title="Billing workbench"
      description="Charges earned from jobs, storage, handling and recurring obligations, ready to be grouped for invoicing."
    >
      <div className="space-y-5">
        <FinNote />
        <Tabs
          label="Billing areas"
          items={tabs.filter((t) => t.show).map((t) => ({ value: t.value, label: t.label }))}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />
        {tab === 'workbench' ? <WorkbenchTab /> : null}
        {tab === 'obligations' ? <ObligationsTab /> : null}
        {tab === 'history' ? <HistoryTab /> : null}
        <ListChromeReset>
          {tab === 'preparations' ? <PreparationsTab /> : null}
          {tab === 'reconciliation' ? <ReconciliationPanel /> : null}
          {tab === 'contribution' ? <ContributionTab /> : null}
          {tab === 'exceptions' ? <ExceptionsTab /> : null}
          {tab === 'automation' ? <AutomationRunsTab /> : null}
        </ListChromeReset>
      </div>
    </ListPage>
  );
}

function ReconciliationPanel() {
  return <ReconciliationTab jobOptions={useJobOptions()} />;
}

function useJobOptions() {
  const jobs = useJobs({ search: '', status: 'All', page: 1, pageSize: 100 });
  return (jobs.data?.items ?? []).map((j) => ({
    value: j.id,
    label: `${j.jobNumber}${j.customerName ? ` · ${j.customerName}` : ''}`,
  }));
}

/** OP011.01–.03, .05 — GET /charges with filters; select charges and prepare an invoice. */
function WorkbenchTab() {
  const can = useBillCan();
  const customers = useNames(CUSTOMER);
  const vendors = useNames(VENDOR);
  const jobOptions = useJobOptions();
  const [f, setF] = useState({
    direction: 'CustomerCharge',
    customerId: '',
    vendorId: '',
    warehouseId: '',
    jobId: '',
    chargeSourceModule: '',
    currencyCode: '',
    eligibilityState: '',
  });
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Record<string, Charge>>({});
  const [preparing, setPreparing] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((x) => ({ ...x, [k]: v }));
  };
  const q = useBillGet<ChargePage>(
    withQuery(`${BILL}/charges`, { ...f, page: String(page), pageSize: String(PAGE) }),
  );
  const rows = q.data?.items ?? [];
  const chosen = Object.values(picked);
  const first = chosen[0];
  const mixed =
    first &&
    chosen.some(
      (c) =>
        c.direction !== first.direction ||
        c.currencyCode !== first.currencyCode ||
        (c.customerId ?? '') !== (first.customerId ?? '') ||
        (c.vendorId ?? '') !== (first.vendorId ?? ''),
    );
  const toggle = (c: Charge) =>
    setPicked((p) => {
      const n = { ...p };
      if (n[c.id]) delete n[c.id];
      else n[c.id] = c;
      return n;
    });
  const selectable = (c: Charge) => SELECTABLE.includes(c.eligibilityState) && !c.isHistoricallyUnresolved;
  const party = (c: Charge) =>
    c.direction === 'VendorObligation'
      ? (vendors[String(c.vendorId)] ?? d(c.vendorId))
      : (customers[String(c.customerId)] ?? d(c.customerId));
  const columns: Column<Charge>[] = [
    {
      key: 'pick',
      header: 'Select',
      cell: (c) =>
        selectable(c) ? (
          <input
            type="checkbox"
            className="size-4"
            aria-label={`Select ${c.chargeNumber}`}
            checked={!!picked[c.id]}
            onChange={() => toggle(c)}
          />
        ) : null,
    },
    {
      key: 'n',
      header: 'Charge',
      cell: (c) => (
        <div>
          <Link to="/ops/billing/charges/$id" params={{ id: c.id }} className="font-medium text-brand">
            {c.chargeNumber}
          </Link>
          <span className="block text-caption text-fg-muted">
            {words(c.chargeSourceModule)} · {d(c.chargeTypeCode)}
          </span>
        </div>
      ),
    },
    { key: 'p', header: f.direction === 'VendorObligation' ? 'Vendor' : 'Customer', cell: party },
    {
      key: 'per',
      header: 'Period',
      hideOnMobile: true,
      cell: (c) => (c.periodStart ? `${c.periodStart} → ${d(c.periodEnd)}` : dt(c.createdAtUtc)),
    },
    {
      key: 'q',
      header: 'Unbilled qty',
      cell: (c) => `${num(availableQty(c))} / ${num(c.eligibleQuantity)} ${d(c.uomCode)}`,
    },
    {
      key: 'e',
      header: 'Eligible',
      align: 'right',
      hideOnMobile: true,
      cell: (c) => money(c.eligibleAmount, c.currencyCode),
    },
    {
      key: 'r',
      header: 'Reserved',
      align: 'right',
      hideOnMobile: true,
      cell: (c) => money(c.reservedAmount ?? 0, c.currencyCode),
    },
    {
      key: 'al',
      header: 'Allocated',
      align: 'right',
      hideOnMobile: true,
      cell: (c) => money(c.allocatedAmount ?? 0, c.currencyCode),
    },
    {
      key: 'a',
      header: 'Available',
      align: 'right',
      cell: (c) => <span className="font-medium">{money(availableAmt(c), c.currencyCode)}</span>,
    },
    {
      key: 's',
      header: 'Eligibility',
      cell: (c) => (
        <div className="flex flex-wrap gap-1">
          <StateBadge s={c.eligibilityState} />
          {c.reviewState ? <Badge tone="neutral">Review: {words(c.reviewState)}</Badge> : null}
          {c.isHistoricallyUnresolved ? <Badge tone="danger">Unresolved measurement</Badge> : null}
        </div>
      ),
    },
  ];
  const activeFilters =
    [f.customerId, f.vendorId, f.warehouseId, f.jobId, f.chargeSourceModule, f.currencyCode].filter(Boolean)
      .length + (f.direction !== 'CustomerCharge' ? 1 : 0);
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Unbilled charges"
        views={[
          { value: '', label: 'Charges open for billing' },
          ...ELIGIBILITY.map((x) => ({ value: x, label: `${words(x)} charges` })),
        ]}
        view={f.eligibilityState}
        viewLabel="State"
        onView={set('eligibilityState')}
        filterCount={activeFilters}
        onClearFilters={() => {
          setPage(1);
          setPicked({});
          setF((x) => ({
            ...x,
            direction: 'CustomerCharge',
            customerId: '',
            vendorId: '',
            warehouseId: '',
            jobId: '',
            chargeSourceModule: '',
            currencyCode: '',
          }));
        }}
        filters={
          <>
            {can('vendor_cost_view') ? (
              <PickField
                label="Direction"
                required
                options={DIRECTIONS.map((x) => ({
                  value: x,
                  label: x === 'CustomerCharge' ? 'Customer charges' : 'Vendor costs',
                }))}
                value={f.direction}
                onChange={(v) => {
                  setPicked({});
                  set('direction')(v);
                }}
              />
            ) : null}
            {f.direction === 'VendorObligation' ? (
              <LookupPick
                label="Vendor"
                spec={VENDOR}
                value={f.vendorId}
                onChange={set('vendorId')}
                allLabel="All vendors"
              />
            ) : (
              <LookupPick
                label="Customer"
                spec={CUSTOMER}
                value={f.customerId}
                onChange={set('customerId')}
                allLabel="All customers"
              />
            )}
            <LookupPick
              label="Warehouse"
              spec={WAREHOUSE}
              value={f.warehouseId}
              onChange={set('warehouseId')}
              allLabel="All warehouses"
            />
            <PickField
              label="Job"
              searchable
              options={[{ value: '', label: 'All jobs' }, ...jobOptions]}
              value={f.jobId}
              onChange={set('jobId')}
            />
            <PickField
              label="Source"
              options={[
                { value: '', label: 'All sources' },
                { value: 'Storage', label: 'Storage' },
                { value: 'Recurring', label: 'Recurring' },
              ]}
              value={f.chargeSourceModule}
              onChange={set('chargeSourceModule')}
            />
            <TextField
              label="Currency"
              value={f.currencyCode}
              maxLength={3}
              onChange={(e) => set('currencyCode')(e.target.value.toUpperCase())}
            />
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-5 py-3">
          <p className="text-body-s" role="status">
            {chosen.length
              ? `${chosen.length} selected · ${money(
                  chosen.reduce((t, c) => t + availableAmt(c), 0),
                  first?.currencyCode,
                )}`
              : 'Tick the charges to bill together (same customer and currency).'}
          </p>
          <div className="flex gap-2">
            {chosen.length ? (
              <Button variant="ghost" onClick={() => setPicked({})}>
                Clear
              </Button>
            ) : null}
            {can('prepare') ? (
              <Button
                icon={<FileText aria-hidden="true" />}
                disabled={!chosen.length || !!mixed}
                onClick={() => setPreparing(true)}
              >
                Prepare invoice
              </Button>
            ) : null}
          </div>
        </div>
        {mixed ? (
          <p role="alert" className="px-5 pb-3 text-body-s text-danger">
            Selected charges must share direction, customer or vendor, and currency — one invoice per party
            and currency.
          </p>
        ) : null}
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Unbilled charges"
          exportName="Unbilled charges"
          rows={rows}
          loading={q.isPending}
          rowKey={(c) => c.id}
          emptyTitle="No charges to bill"
          columns={columns}
          footer={
            q.data ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      {preparing ? (
        <PrepareDialog
          charges={chosen}
          onClose={() => setPreparing(false)}
          onReserved={() => setPicked({})}
        />
      ) : null}
    </Card>
  );
}

/** OP011.02–.04 — GET/POST /obligations, POST /recurring/generate. */
function ObligationsTab() {
  const can = useBillCan();
  const write = useBillWrite();
  const customers = useNames(CUSTOMER);
  const vendors = useNames(VENDOR);
  const [f, setF] = useState({ direction: '', customerId: '', warehouseId: '' });
  const [action, setAction] = useState<ActionSpec>();
  const [generated, setGenerated] = useState<Row[]>();
  const q = useBillGet<Row[]>(
    withQuery(`${BILL}/obligations`, f),
    f.direction !== 'VendorObligation' || can('vendor_cost_view'),
  );
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const lookups = {
    customerId: CUSTOMER,
    vendorId: VENDOR,
    warehouseId: WAREHOUSE,
    serviceId: { resource: 'services', value: 'id' },
    currencyCode: { resource: 'currencies', value: 'isoCode' },
    chargeTypeId: { resource: 'charge-types', value: 'id' },
    billingFrequencyCode: { resource: 'billing-frequencies', value: 'code' },
    rateSourceId: { resource: 'storage-rates', value: 'id' },
  };
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Obligations"
        newLabel="New obligation"
        onNew={
          can('confirm')
            ? () =>
                setAction({
                  title: 'New billing obligation',
                  description:
                    'What is billed, to whom, how it is priced and how often. Saving the same key again returns the existing obligation.',
                  schema: 'CreateBillingObligationRequest',
                  include: [
                    'obligationKey',
                    'direction',
                    'customerId',
                    'vendorId',
                    'warehouseId',
                    'serviceId',
                    'chargeTypeId',
                    'priceCalculationMethod',
                    'currencyCode',
                    'effectiveFrom',
                    'effectiveTo',
                    'billingFrequencyCode',
                    'groupingDimension',
                    'billingTrigger',
                    'rateSourceType',
                    'rateSourceId',
                    'anchorDay',
                    'customIntervalDays',
                    'prorationPolicy',
                  ],
                  initial: {
                    direction: 'CustomerCharge',
                    groupingDimension: 'Contract',
                    billingTrigger: 'ElapsedPeriod',
                  },
                  choices: { direction: DIRECTIONS },
                  lookups,
                  check: (b) =>
                    b.direction === 'CustomerCharge' && !b.customerId
                      ? 'A customer charge needs the customer.'
                      : b.direction === 'VendorObligation' && !b.vendorId
                        ? 'A vendor obligation needs the vendor.'
                        : undefined,
                  path: `${BILL}/obligations`,
                  submitLabel: 'Save obligation',
                  done: 'Obligation saved',
                })
            : undefined
        }
        moreItems={
          can('confirm')
            ? [
                {
                  label: 'Generate recurring charges',
                  onSelect: () =>
                    setAction({
                      title: 'Generate recurring charges',
                      description:
                        'Creates one charge per fully elapsed period of each active fixed-price obligation up to the date. Periods already charged are skipped.',
                      schema: 'GenerateRecurringChargesRequest',
                      include: ['asOfDate', 'customerId', 'vendorId', 'direction'],
                      choices: { direction: DIRECTIONS },
                      lookups: { customerId: CUSTOMER, vendorId: VENDOR },
                      path: `${BILL}/recurring/generate`,
                      submitLabel: 'Generate',
                      done: 'Recurring charges generated',
                      onDone: (r) => setGenerated((Array.isArray(r) ? r : []) as Row[]),
                    }),
                },
              ]
            : []
        }
        exportName="Billing obligations"
        filterCount={[f.direction, f.customerId, f.warehouseId].filter(Boolean).length}
        onClearFilters={() => setF({ direction: '', customerId: '', warehouseId: '' })}
        filters={
          <>
            <PickField
              label="Direction"
              options={[
                { value: '', label: 'Both' },
                ...DIRECTIONS.filter((x) => x === 'CustomerCharge' || can('vendor_cost_view')).map((x) => ({
                  value: x,
                  label: words(x),
                })),
              ]}
              value={f.direction}
              onChange={set('direction')}
            />
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={f.customerId}
              onChange={set('customerId')}
              allLabel="All customers"
            />
            <LookupPick
              label="Warehouse"
              spec={WAREHOUSE}
              value={f.warehouseId}
              onChange={set('warehouseId')}
              allLabel="All warehouses"
            />
          </>
        }
      >
        {generated ? (
          <p role="status" className="mx-5 mb-3 rounded-lg border border-border-subtle p-3 text-body-s">
            {generated.length
              ? `${generated.length} recurring charge(s) generated — see Unbilled charges.`
              : 'No new periods to charge.'}
          </p>
        ) : null}
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Billing obligations"
          exportName="Billing obligations"
          rows={q.data ?? []}
          loading={q.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No obligations"
          columns={[
            {
              key: 'k',
              header: 'Key',
              cell: (r) => (
                <div>
                  <span className="font-medium">{d(r.obligationKey)}</span>
                  <span className="block text-caption text-fg-muted">{words(r.direction)}</span>
                </div>
              ),
            },
            {
              key: 'p',
              header: 'Party',
              cell: (r) =>
                r.direction === 'VendorObligation'
                  ? (vendors[String(r.vendorId)] ?? d(r.vendorId))
                  : (customers[String(r.customerId)] ?? d(r.customerId)),
            },
            {
              key: 'm',
              header: 'Pricing',
              cell: (r) => `${words(r.priceCalculationMethod)} · ${d(r.currencyCode)}`,
            },
            {
              key: 'f',
              header: 'Frequency',
              hideOnMobile: true,
              cell: (r) => `${d(r.billingFrequencyCode)} · ${words(r.billingTrigger)}`,
            },
            {
              key: 'e',
              header: 'Effective',
              hideOnMobile: true,
              cell: (r) => `${d(r.effectiveFrom)} → ${d(r.effectiveTo)}`,
            },
            { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
          ]}
        />
      </ListPage>
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Card>
  );
}

const PREP_PAGE = 25;
const HIST_PAGE = 50;

/** BE-052 — GET /preparations: paged, filtered list from the server (replaces the browser-kept list). */
function PreparationsTab() {
  const navigate = useNavigate();
  const can = useBillCan();
  const customers = useNames(CUSTOMER);
  const vendors = useNames(VENDOR);
  const empty = { direction: '', status: '', customerId: '', fromDate: '', toDate: '' };
  const [f, setF] = useState(empty);
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof empty) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setPage(1);
  };
  const q = useBillGet<PreparationList>(
    withQuery(`${BILL}/preparations`, { ...f, page: String(page), pageSize: String(PREP_PAGE) }),
  );
  const total = Number(q.data?.totalCount ?? 0);
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Preparations"
        description="Charges grouped for invoicing. Start one from Unbilled charges by ticking charges and choosing “Prepare invoice”."
        filterCount={Object.values(f).filter(Boolean).length}
        onClearFilters={() => {
          setF(empty);
          setPage(1);
        }}
        filters={
          <>
            {can('vendor_cost_view') ? (
              <PickField
                label="Direction"
                options={[
                  { value: '', label: 'All' },
                  { value: 'CustomerCharge', label: 'Customer charges' },
                  { value: 'VendorObligation', label: 'Vendor costs' },
                ]}
                value={f.direction}
                onChange={set('direction')}
              />
            ) : null}
            <PickField
              label="Status"
              options={[
                { value: '', label: 'All' },
                { value: 'Reserved', label: 'Reserved' },
                { value: 'Cancelled', label: 'Cancelled' },
              ]}
              value={f.status}
              onChange={set('status')}
            />
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={f.customerId}
              onChange={set('customerId')}
              allLabel="All customers"
            />
            <TextField
              label="From"
              type="date"
              value={f.fromDate}
              onChange={(e) => set('fromDate')(e.target.value)}
            />
            <TextField
              label="To"
              type="date"
              value={f.toDate}
              onChange={(e) => set('toDate')(e.target.value)}
            />
          </>
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Preparations"
          exportName="Billing preparations"
          rows={q.data?.items ?? []}
          loading={q.isPending}
          rowKey={(r) => r.session.id}
          onRowClick={(r) =>
            void navigate({ to: '/ops/billing/preparations/$id', params: { id: r.session.id } })
          }
          emptyTitle="No preparations"
          emptyDescription="Tick charges under Unbilled charges and choose “Prepare invoice” to start one."
          columns={[
            {
              key: 'n',
              header: 'Preparation',
              cell: (r) => (
                <Link
                  to="/ops/billing/preparations/$id"
                  params={{ id: r.session.id }}
                  className="font-medium text-brand"
                >
                  {r.session.preparationNumber}
                </Link>
              ),
            },
            {
              key: 'p',
              header: 'Customer / vendor',
              cell: (r) =>
                r.session.vendorId
                  ? (vendors[r.session.vendorId] ?? '—')
                  : (customers[String(r.session.customerId)] ?? '—'),
            },
            {
              key: 'dt',
              header: 'Billing date',
              hideOnMobile: true,
              cell: (r) => d(r.session.requestedBillingDate),
            },
            {
              key: 'a',
              header: 'Subtotal',
              align: 'right',
              cell: (r) => money(r.session.operationalSubtotal, r.session.currencyCode),
            },
            { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.session.status} /> },
            {
              key: 'i',
              header: 'Invoices',
              hideOnMobile: true,
              cell: (r) => linkedInvoiceSummary(r.linkedInvoices),
            },
          ]}
          footer={
            total > PREP_PAGE ? (
              <Pagination page={page} pageSize={PREP_PAGE} total={total} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
    </Card>
  );
}

/** BE-053 — GET /history: paged (50 a page), filtered by customer, job, status and dates. */
function HistoryTab() {
  const jobOptions = useJobOptions();
  const empty = { customerId: '', jobId: '', status: '', fromDate: '', toDate: '' };
  const [f, setF] = useState(empty);
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof empty) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setPage(1);
  };
  const q = useBillGet<Row[]>(
    withQuery(`${BILL}/history`, { ...f, page: String(page), pageSize: String(HIST_PAGE) }),
  );
  const rows = (q.data ?? []).map(
    (x) =>
      x as unknown as {
        charge: Charge;
        adjustments: Row[];
        reservations: Row[];
        linkedInvoices?: LinkedInvoice[] | null;
      },
  );
  return (
    <Card>
      <ListPage
        level={2}
        framed={false}
        title="Billing history"
        description="Charges with their corrections, reservations and the invoices that took them."
        filterCount={Object.values(f).filter(Boolean).length}
        onClearFilters={() => {
          setF(empty);
          setPage(1);
        }}
        filters={
          <>
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={f.customerId}
              onChange={set('customerId')}
              allLabel="All customers"
            />
            <PickField
              label="Job"
              searchable
              options={[{ value: '', label: 'All jobs' }, ...jobOptions]}
              value={f.jobId}
              onChange={set('jobId')}
            />
            <PickField
              label="State"
              options={[
                { value: '', label: 'All' },
                ...ELIGIBILITY.map((x) => ({ value: x, label: words(x) })),
              ]}
              value={f.status}
              onChange={set('status')}
            />
            <TextField
              label="From"
              type="date"
              value={f.fromDate}
              onChange={(e) => set('fromDate')(e.target.value)}
            />
            <TextField
              label="To"
              type="date"
              value={f.toDate}
              onChange={(e) => set('toDate')(e.target.value)}
            />
          </>
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Billing history"
          exportName="Billing history"
          rows={rows}
          loading={q.isPending}
          rowKey={(r) => r.charge.id}
          emptyTitle="No billing history"
          columns={[
            {
              key: 'n',
              header: 'Charge',
              cell: (r) => (
                <Link
                  to="/ops/billing/charges/$id"
                  params={{ id: r.charge.id }}
                  className="font-medium text-brand"
                >
                  {r.charge.chargeNumber}
                </Link>
              ),
            },
            { key: 'd', header: 'Direction', cell: (r) => words(r.charge.direction) },
            {
              key: 'a',
              header: 'Amount',
              cell: (r) => money(r.charge.eligibleAmount, r.charge.currencyCode),
            },
            { key: 's', header: 'State', cell: (r) => <StateBadge s={r.charge.eligibilityState} /> },
            {
              key: 'i',
              header: 'Invoices',
              hideOnMobile: true,
              cell: (r) => linkedInvoiceSummary(r.linkedInvoices),
            },
            {
              key: 'x',
              header: 'Corrections · reservations',
              hideOnMobile: true,
              cell: (r) => `${r.adjustments.length} · ${r.reservations.length}`,
            },
          ]}
          footer={
            page > 1 || rows.length === HIST_PAGE ? (
              <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
                <span>Page {page}</span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={rows.length < HIST_PAGE}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null
          }
        />
      </ListPage>
    </Card>
  );
}

/** GET /contribution — operational contribution (not statutory profit). */
function ContributionTab() {
  const jobOptions = useJobOptions();
  const [f, setF] = useState({ jobId: '', currencyCode: 'AED' });
  const q = useBillGet<Row>(withQuery(`${BILL}/contribution`, f));
  const c = q.data;
  const cur = c?.currencyCode;
  const items: [string, string][] = [
    ['Earned service (eligible)', 'eligibleEarnedServiceAmount'],
    ['Estimated cost', 'estimatedCostAmount'],
    ['Committed cost', 'committedCostAmount'],
    ['Completed, not yet invoiced cost', 'completedUninvoicedCostAmount'],
    ['Verified operational cost', 'verifiedApplicableOperationalCost'],
    ['Invoiced cost', 'invoicedCostAmount'],
    ['Vendor variance', 'vendorVarianceAmount'],
    ['Internal resource cost', 'internalResourceCostAmount'],
  ];
  return (
    <Card>
      <CardBody>
        <div className="grid gap-4 sm:grid-cols-2">
          <PickField
            label="Job"
            searchable
            options={[{ value: '', label: 'All jobs' }, ...jobOptions]}
            value={f.jobId}
            onChange={(v) => setF((x) => ({ ...x, jobId: v }))}
          />
          <TextField
            label="Currency"
            maxLength={3}
            value={f.currencyCode}
            onChange={(e) => setF((x) => ({ ...x, currencyCode: e.target.value.toUpperCase() }))}
          />
        </div>
        {q.error ? <ErrorNote error={q.error} /> : null}
        {c ? (
          <div className="mt-4 space-y-3">
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {items.map(([label, k]) => (
                <div key={k} className="rounded-lg border border-border-subtle p-3">
                  <dt className="text-caption text-fg-muted">{label}</dt>
                  <dd className="text-body font-semibold">{money(c[k], cur)}</dd>
                </div>
              ))}
              <div className="rounded-lg border border-brand/40 p-3">
                <dt className="text-caption text-fg-muted">Operational contribution</dt>
                <dd className="text-title-s font-semibold">{money(c.operationalContribution, cur)}</dd>
              </div>
            </dl>
            <p role="note" className="text-caption text-fg-muted">
              {d(c.accountingBoundaryNote)}
            </p>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}

/** OP012.01 / BE-052 — GET /exceptions with assign and resolve (operations.billing.exception_manage). */
function ExceptionsTab() {
  const [status, setStatus] = useState('Open');
  const customers = useNames(CUSTOMER);
  const q = useBillGet<BillingException[]>(withQuery(`${BILL}/exceptions`, { status }));
  const write = useBillWrite();
  const [action, setAction] = useState<ActionSpec>();
  const assign = (r: BillingException): ActionSpec => ({
    title: 'Assign exception',
    description: `${words(r.exceptionCode)}: ${d(r.reason)}`,
    schema: 'AssignBillingExceptionRequest',
    include: ['responsibleUserId', 'reason'],
    required: ['responsibleUserId', 'reason'],
    extra: { concurrencyStamp: r.concurrencyStamp },
    initial: { responsibleUserId: r.responsibleUserId ?? '' },
    lookups: { responsibleUserId: { resource: 'employees', value: 'linkedUserId' } },
    labels: { responsibleUserId: 'Assign to', reason: 'Why' },
    path: `${BILL}/exceptions/${encodeURIComponent(r.id)}/assign`,
    submitLabel: 'Assign',
    done: 'Exception assigned',
  });
  const resolve = (r: BillingException): ActionSpec => ({
    title: 'Resolve exception',
    description: `${words(r.exceptionCode)}: ${d(r.reason)}`,
    schema: 'ResolveBillingExceptionRequest',
    include: ['resolutionNotes'],
    required: ['resolutionNotes'],
    extra: { concurrencyStamp: r.concurrencyStamp },
    labels: { resolutionNotes: 'What was done' },
    path: `${BILL}/exceptions/${encodeURIComponent(r.id)}/resolve`,
    submitLabel: 'Resolve',
    done: 'Exception resolved',
  });
  return (
    <Card>
      <CardBody>
        <PickField
          label="Status"
          options={[
            { value: '', label: 'All' },
            { value: 'Open', label: 'Open' },
            { value: 'Resolved', label: 'Resolved' },
          ]}
          value={status}
          onChange={setStatus}
        />
        <p className="mt-2 text-caption text-fg-muted">
          Exceptions are raised by the billing engine. Assign one to a colleague or resolve it with a note.
        </p>
      </CardBody>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Billing exceptions"
        exportName="Billing exceptions"
        rows={q.data ?? []}
        loading={q.isPending}
        rowKey={(r) => String(r.id)}
        emptyTitle="No exceptions"
        columns={[
          {
            key: 'c',
            header: 'Code',
            cell: (r) => <span className="font-medium">{words(r.exceptionCode)}</span>,
          },
          { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
          {
            key: 'p',
            header: 'Customer',
            hideOnMobile: true,
            cell: (r) => (r.customerId ? (customers[r.customerId] ?? '—') : '—'),
          },
          {
            key: 'ch',
            header: 'Charge',
            hideOnMobile: true,
            cell: (r) =>
              r.chargeId ? (
                <Link to="/ops/billing/charges/$id" params={{ id: String(r.chargeId) }} className="text-link">
                  Open charge
                </Link>
              ) : (
                '—'
              ),
          },
          {
            key: 'o',
            header: 'Assigned',
            hideOnMobile: true,
            cell: (r) => (r.responsibleUserId ? 'Assigned' : 'Not assigned'),
          },
          { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
          { key: 't', header: 'Raised', hideOnMobile: true, cell: (r) => dt(r.createdAtUtc) },
          {
            key: 'a',
            header: <span className="sr-only">Actions</span>,
            align: 'right',
            cell: (r) =>
              exceptionOpen(r.status) ? (
                <RowActions
                  record={`exception ${words(r.exceptionCode)}`}
                  actions={[
                    { kind: 'other', verb: 'Assign', onClick: () => setAction(assign(r)) },
                    { kind: 'other', verb: 'Resolve', onClick: () => setAction(resolve(r)) },
                  ]}
                />
              ) : null,
          },
        ]}
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </Card>
  );
}
