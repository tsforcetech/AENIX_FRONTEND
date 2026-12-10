import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { formatDate } from '@/shared/utils/format';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import type { LookupSpec } from '@/features/master-data/registry';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d } from '@/features/ops-shared/ops-ui';
import { today } from '@/features/commercial/commercial-api';
import { FIN, aed, useFinCan, useFinGet, words } from './finance-api';
import { Amt, NeedInput, Totals, firstOfYear, right, useNames } from './finance-ui';
import { PrintButton, PrintExportActions } from '@/features/documents/PrintButton';

/**
 * Receivables and payables (FE-INT-05-B), read only. Source FinanceEndpoints.cs (FE:465-491, 836-872),
 * VendorSettlementEndpoints.cs (VSE:416-443); DTOs FinanceDtos.cs (FD), StatementReportDtos.cs (SRD),
 * VendorSettlementDtos.cs (VSD); FinanceModels.cs (FM:555-581, 973-999). Party scope is applied by the server.
 */
const CUSTOMER: LookupSpec = { resource: 'customers', value: 'id' };
const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };
const STATES = ['Open', 'PartiallySettled', 'Settled', 'Reversed'] as const;

const q = (o: Record<string, string>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  return p.toString();
};
const stateTone = (s: string) =>
  s === 'Settled' ? 'success' : s === 'PartiallySettled' ? 'warning' : s === 'Reversed' ? 'neutral' : 'info';
const State = ({ s }: { s: unknown }) => <Badge tone={stateTone(String(s))}>{words(s)}</Badge>;

interface OpenItem {
  id: string;
  internalDocumentNumber: string;
  supplierInvoiceRef?: string | null;
  customerId?: string;
  vendorId?: string;
  invoiceDate: string;
  dueDate?: string | null;
  currencyCode: string;
  originalAmount: number;
  remainingAmount: number;
  remainingAedCarryingAmount: number;
  financialState: string;
  disputeStatus?: string | null;
}
interface Movement {
  accountingDate: string;
  documentType: string;
  internalDocumentNumber: string;
  currencyCode: string;
  debitAmount: number;
  creditAmount: number;
  runningBalance: number;
  dueDate?: string | null;
}
interface ArAging {
  customerId: string;
  currencyCode: string;
  totalOpenAmount: number;
  totalOpenAed: number;
  currentNotDueAed: number;
  days1To30Aed: number;
  days31To60Aed: number;
  days61To90Aed: number;
  daysOver90Aed: number;
}
interface CustomerStatement {
  closingBalanceByCurrency: Record<string, number>;
  totalClosingAedCarryingAmount: number;
  separateCustomerAdvanceBalanceAed: number;
  customerCreditBalanceAed: number;
  movements: Movement[];
  openItems: OpenItem[];
}
interface Exposure {
  approvedCreditLimit?: number | null;
  creditLimitCurrency: string;
  openReceivableAed: number;
  overdueReceivableAed: number;
  disputedAmountAed: number;
  unbilledEarnedAmountAed: number;
  availableCustomerAdvanceAed: number;
  customerCreditBalanceAed: number;
  isOnCreditHold: boolean;
  activeHolds: { id: string; scopeType: string; reason: string; heldAtUtc: string }[];
}
interface ApAging {
  vendors: {
    vendorId: string;
    currencyCode: string;
    current: number;
    days1To30: number;
    days31To60: number;
    days61To90: number;
    over90Days: number;
    totalOutstanding: number;
    availableAdvances: number;
    availableCredits: number;
  }[];
}
interface VendorStatement {
  currencies: {
    currencyCode: string;
    openingBalance: number;
    periodInvoicesAndDebits: number;
    periodPaymentsAndCredits: number;
    closingBalance: number;
    availableAdvances: number;
    availableSupplierCredits: number;
    lines: {
      date: string;
      documentType: string;
      documentNumber: string;
      reference?: string | null;
      debitAmount: number;
      creditAmount: number;
      runningBalance: number;
    }[];
  }[];
}
interface Uninvoiced {
  fulfillmentId: string;
  purchaseOrderNumber: string;
  vendorId: string;
  currencyCode: string;
  verifiedActualCost: number;
  remainingRecognizedAccrual: number;
  remainingUninvoicedQuantity: number;
  completedAtUtc: string;
}

const money = (v: unknown, c: string) => `${c} ${aed(v)}`;

function StateFilter({ value, set }: { value: string; set: (v: string) => void }) {
  return (
    <SelectField
      label="State"
      value={value}
      onChange={(e) => set(e.target.value)}
      options={[{ value: '', label: 'All states' }, ...STATES.map((s) => ({ value: s, label: words(s) }))]}
    />
  );
}

function openItemColumns(party: (id: unknown) => string, kind: 'customer' | 'vendor') {
  return [
    {
      key: 'n',
      header: 'Document',
      cell: (x: OpenItem) => (
        <span className="font-medium">
          {x.internalDocumentNumber}
          {x.supplierInvoiceRef ? <span className="text-fg-muted"> · {x.supplierInvoiceRef}</span> : null}
        </span>
      ),
    },
    {
      key: 'p',
      header: kind === 'customer' ? 'Customer' : 'Vendor',
      cell: (x: OpenItem) => party(kind === 'customer' ? x.customerId : x.vendorId),
    },
    { key: 'i', header: 'Invoice date', cell: (x: OpenItem) => x.invoiceDate, hideOnMobile: true },
    { key: 'due', header: 'Due', cell: (x: OpenItem) => d(x.dueDate) },
    {
      key: 'o',
      header: 'Original',
      align: right,
      hideOnMobile: true,
      cell: (x: OpenItem) => money(x.originalAmount, x.currencyCode),
    },
    {
      key: 'r',
      header: 'Remaining',
      align: right,
      cell: (x: OpenItem) => money(x.remainingAmount, x.currencyCode),
    },
    {
      key: 'ra',
      header: 'Remaining (AED)',
      align: right,
      cell: (x: OpenItem) => aed(x.remainingAedCarryingAmount),
    },
    {
      key: 's',
      header: 'State',
      cell: (x: OpenItem) => (
        <span className="flex flex-wrap gap-1">
          <State s={x.financialState} />
          {x.disputeStatus && x.disputeStatus !== 'None' ? (
            <Badge tone="danger">{words(x.disputeStatus)}</Badge>
          ) : null}
        </span>
      ),
    },
  ];
}

/* ---------------- Receivables ---------------- */

function ArAgingTab({ names }: { names: (id: unknown) => string }) {
  const [asOf, setAsOf] = useState(today());
  const [cust, setCust] = useState('');
  const r = useFinGet<ArAging[]>(`${FIN}/ar/aging?${q({ asOfDate: asOf, customerId: cust })}`, !!asOf);
  const rows = r.data ?? [];
  const sum = (k: keyof ArAging) => rows.reduce((s, x) => s + Number(x[k] ?? 0), 0);
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <TextField
          label="As of"
          type="date"
          required
          value={asOf}
          onChange={(e) => setAsOf(e.target.value)}
        />
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
      </Card>
      {!asOf ? (
        <NeedInput text="Choose a date." />
      ) : (
        <DataTable
          caption="Receivables ageing (AED)"
          exportName="Receivables ageing (AED)"
          rows={r.data}
          loading={r.isPending}
          error={r.error}
          rowKey={(x) => `${x.customerId}-${x.currencyCode}`}
          emptyTitle="Nothing is owed by customers"
          columns={[
            { key: 'c', header: 'Customer', cell: (x) => `${names(x.customerId)} · ${x.currencyCode}` },
            { key: 'n', header: 'Not due', align: right, cell: (x) => aed(x.currentNotDueAed) },
            { key: '1', header: '1–30', align: right, cell: (x) => aed(x.days1To30Aed) },
            { key: '2', header: '31–60', align: right, cell: (x) => aed(x.days31To60Aed) },
            { key: '3', header: '61–90', align: right, cell: (x) => aed(x.days61To90Aed) },
            { key: '4', header: 'Over 90', align: right, cell: (x) => <Amt v={x.daysOver90Aed} /> },
            { key: 't', header: 'Total', align: right, cell: (x) => <strong>{aed(x.totalOpenAed)}</strong> },
          ]}
          footer={
            rows.length > 1 ? (
              <p className="px-4 py-2 text-right text-body-s font-semibold">
                Total {aed(sum('totalOpenAed'))} AED · over 90 days {aed(sum('daysOver90Aed'))}
              </p>
            ) : null
          }
        />
      )}
    </div>
  );
}

function ArOpenItemsTab({ names }: { names: (id: unknown) => string }) {
  const [cust, setCust] = useState('');
  const [state, setState] = useState('Open');
  const r = useFinGet<OpenItem[]>(`${FIN}/ar/open-items?${q({ customerId: cust, financialState: state })}`);
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
        <StateFilter value={state} set={setState} />
      </Card>
      <DataTable
        caption="Customer open items"
        exportName="Customer open items"
        rows={r.data}
        loading={r.isPending}
        error={r.error}
        rowKey={(x) => x.id}
        emptyTitle="No open items"
        columns={openItemColumns(names, 'customer')}
      />
    </div>
  );
}

function CustomerStatementTab() {
  const [cust, setCust] = useState('');
  const [from, setFrom] = useState(firstOfYear());
  const [asOf, setAsOf] = useState(today());
  const r = useFinGet<CustomerStatement>(
    `${FIN}/ar/customer-statement?${q({ customerId: cust, fromDate: from, asOfDate: asOf })}`,
    !!cust && !!asOf,
  );
  const x = useFinGet<Exposure>(`${FIN}/ar/credit-exposure/${encodeURIComponent(cust)}`, !!cust);
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick label="Customer" required spec={CUSTOMER} value={cust} onChange={setCust} />
        <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField
          label="As of"
          type="date"
          required
          value={asOf}
          onChange={(e) => setAsOf(e.target.value)}
        />
      </Card>
      {cust ? (
        <div className="flex justify-end">
          <PrintButton
            documentTypeCode="CUSTOMER_STATEMENT"
            sourceResourceId={cust}
            sourceLabel="Customer statement"
            label="Print customer statement"
          />
        </div>
      ) : null}
      {!cust || !asOf ? (
        <NeedInput text="Choose a customer and a date." />
      ) : (
        <>
          <Loadable q={x}>
            {(e) => (
              <Totals
                title="Credit exposure"
                ok={!e.isOnCreditHold}
                okLabel="No credit hold"
                badLabel="On credit hold"
                items={[
                  {
                    label: 'Credit limit',
                    value:
                      e.approvedCreditLimit == null
                        ? 'Not set'
                        : money(e.approvedCreditLimit, e.creditLimitCurrency),
                  },
                  { label: 'Open receivable (AED)', value: aed(e.openReceivableAed) },
                  { label: 'Overdue (AED)', value: aed(e.overdueReceivableAed) },
                  { label: 'Disputed (AED)', value: aed(e.disputedAmountAed) },
                  { label: 'Earned, not billed (AED)', value: aed(e.unbilledEarnedAmountAed) },
                  {
                    label: 'Advances / credits (AED)',
                    value: `${aed(e.availableCustomerAdvanceAed)} / ${aed(e.customerCreditBalanceAed)}`,
                  },
                  ...e.activeHolds.map((h) => ({ label: `Hold (${words(h.scopeType)})`, value: h.reason })),
                ]}
              />
            )}
          </Loadable>
          <Loadable q={r}>
            {(s) => (
              <>
                <Totals
                  title="Statement"
                  items={[
                    ...Object.entries(s.closingBalanceByCurrency).map(([c, v]) => ({
                      label: `Closing balance ${c}`,
                      value: aed(v),
                    })),
                    { label: 'Closing (AED)', value: aed(s.totalClosingAedCarryingAmount) },
                    { label: 'Advance held (AED)', value: aed(s.separateCustomerAdvanceBalanceAed) },
                  ]}
                />
                <Section title={`Movements (${s.movements.length})`}>
                  <DataTable
                    caption="Statement movements"
                    rows={s.movements}
                    rowKey={(m) => `${m.internalDocumentNumber}-${m.accountingDate}-${m.runningBalance}`}
                    emptyTitle="No movements in this range"
                    columns={[
                      { key: 'd', header: 'Date', cell: (m) => m.accountingDate },
                      { key: 't', header: 'Type', cell: (m) => words(m.documentType) },
                      { key: 'n', header: 'Document', cell: (m) => m.internalDocumentNumber },
                      { key: 'due', header: 'Due', cell: (m) => d(m.dueDate), hideOnMobile: true },
                      {
                        key: 'dr',
                        header: 'Debit',
                        align: right,
                        cell: (m) => (m.debitAmount ? aed(m.debitAmount) : ''),
                      },
                      {
                        key: 'cr',
                        header: 'Credit',
                        align: right,
                        cell: (m) => (m.creditAmount ? aed(m.creditAmount) : ''),
                      },
                      {
                        key: 'b',
                        header: 'Balance',
                        align: right,
                        cell: (m) => `${m.currencyCode} ${aed(m.runningBalance)}`,
                      },
                    ]}
                  />
                </Section>
              </>
            )}
          </Loadable>
        </>
      )}
    </div>
  );
}

/* ---------------- Payables ---------------- */

function ApAgingTab({ names }: { names: (id: unknown) => string }) {
  const [asOf, setAsOf] = useState(today());
  const [v, setV] = useState('');
  const r = useFinGet<ApAging>(`${FIN}/reports/ap-aging?${q({ asOfDate: asOf, vendorId: v })}`, !!asOf);
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <TextField
          label="As of"
          type="date"
          required
          value={asOf}
          onChange={(e) => setAsOf(e.target.value)}
        />
        <LookupPick label="Vendor" spec={VENDOR} value={v} onChange={setV} allLabel="All vendors" />
      </Card>
      {!asOf ? (
        <NeedInput text="Choose a date." />
      ) : (
        <DataTable
          caption="Payables ageing"
          exportName="Payables ageing"
          rows={r.data?.vendors}
          loading={r.isPending}
          error={r.error}
          rowKey={(x) => `${x.vendorId}-${x.currencyCode}`}
          emptyTitle="Nothing is owed to vendors"
          columns={[
            { key: 'v', header: 'Vendor', cell: (x) => `${names(x.vendorId)} · ${x.currencyCode}` },
            { key: 'n', header: 'Not due', align: right, cell: (x) => aed(x.current) },
            { key: '1', header: '1–30', align: right, cell: (x) => aed(x.days1To30) },
            { key: '2', header: '31–60', align: right, cell: (x) => aed(x.days31To60) },
            { key: '3', header: '61–90', align: right, cell: (x) => aed(x.days61To90) },
            { key: '4', header: 'Over 90', align: right, cell: (x) => <Amt v={x.over90Days} /> },
            {
              key: 't',
              header: 'Total',
              align: right,
              cell: (x) => <strong>{aed(x.totalOutstanding)}</strong>,
            },
            {
              key: 'a',
              header: 'Advances / credits',
              align: right,
              hideOnMobile: true,
              cell: (x) => `${aed(x.availableAdvances)} / ${aed(x.availableCredits)}`,
            },
          ]}
        />
      )}
    </div>
  );
}

const AP_PAGE = 50;
function ApOpenItemsTab({ names }: { names: (id: unknown) => string }) {
  const [v, setV] = useState('');
  const [state, setState] = useState('Open');
  const [due, setDue] = useState('');
  const [page, setPage] = useState(1);
  const reset =
    <T,>(f: (x: T) => void) =>
    (x: T) => {
      setPage(1);
      f(x);
    };
  const r = useFinGet<{ items: OpenItem[]; totalCount: number }>(
    `${FIN}/ap-open-items?${q({ vendorId: v, state, dueBefore: due, page: String(page), pageSize: String(AP_PAGE) })}`,
  );
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick label="Vendor" spec={VENDOR} value={v} onChange={reset(setV)} allLabel="All vendors" />
        <StateFilter value={state} set={reset(setState)} />
        <TextField
          label="Due before"
          type="date"
          value={due}
          onChange={(e) => reset(setDue)(e.target.value)}
        />
      </Card>
      <DataTable
        caption="Vendor open items"
        exportName="Vendor open items"
        rows={r.data?.items}
        loading={r.isPending}
        error={r.error}
        rowKey={(x) => x.id}
        emptyTitle="No open items"
        columns={openItemColumns(names, 'vendor')}
        footer={
          r.data && r.data.totalCount > AP_PAGE ? (
            <Pagination page={page} pageSize={AP_PAGE} total={r.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
    </div>
  );
}

function VendorStatementTab() {
  const [v, setV] = useState('');
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const ready = !!v && !!from && !!to && from <= to;
  const r = useFinGet<VendorStatement>(
    `${FIN}/reports/vendor-statement?${q({ vendorId: v, fromDate: from, toDate: to })}`,
    ready,
  );
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick label="Vendor" required spec={VENDOR} value={v} onChange={setV} />
        <TextField label="From" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label="To" type="date" required value={to} onChange={(e) => setTo(e.target.value)} />
      </Card>
      {v ? (
        <div className="flex justify-end">
          <PrintButton
            documentTypeCode="VENDOR_STATEMENT"
            sourceResourceId={v}
            sourceLabel="Vendor statement"
            label="Print vendor statement"
          />
        </div>
      ) : null}
      {!ready ? (
        <NeedInput text="Choose a vendor and a valid date range." />
      ) : (
        <Loadable q={r}>
          {(s) =>
            s.currencies.length === 0 ? (
              <StatusMessage kind="empty" title="No transactions with this vendor in this range" />
            ) : (
              <>
                {s.currencies.map((c) => (
                  <div key={c.currencyCode} className="space-y-3">
                    <Totals
                      title={`Statement in ${c.currencyCode}`}
                      items={[
                        { label: 'Opening', value: aed(c.openingBalance) },
                        { label: 'Invoices & debits', value: aed(c.periodInvoicesAndDebits) },
                        { label: 'Payments & credits', value: aed(c.periodPaymentsAndCredits) },
                        { label: 'Closing', value: <strong>{aed(c.closingBalance)}</strong> },
                        {
                          label: 'Advances / credits available',
                          value: `${aed(c.availableAdvances)} / ${aed(c.availableSupplierCredits)}`,
                        },
                      ]}
                    />
                    <DataTable
                      caption={`${c.currencyCode} statement lines`}
                      rows={c.lines}
                      rowKey={(l) => `${l.documentNumber}-${l.date}-${l.runningBalance}`}
                      emptyTitle="No movements"
                      columns={[
                        { key: 'd', header: 'Date', cell: (l) => l.date },
                        { key: 't', header: 'Type', cell: (l) => words(l.documentType) },
                        { key: 'n', header: 'Document', cell: (l) => l.documentNumber },
                        { key: 'r', header: 'Reference', cell: (l) => d(l.reference), hideOnMobile: true },
                        {
                          key: 'dr',
                          header: 'Debit',
                          align: right,
                          cell: (l) => (l.debitAmount ? aed(l.debitAmount) : ''),
                        },
                        {
                          key: 'cr',
                          header: 'Credit',
                          align: right,
                          cell: (l) => (l.creditAmount ? aed(l.creditAmount) : ''),
                        },
                        { key: 'b', header: 'Balance', align: right, cell: (l) => aed(l.runningBalance) },
                      ]}
                    />
                  </div>
                ))}
              </>
            )
          }
        </Loadable>
      )}
    </div>
  );
}

function UninvoicedTab({ names }: { names: (id: unknown) => string }) {
  const [v, setV] = useState('');
  const r = useFinGet<Uninvoiced[]>(`${FIN}/reports/completed-uninvoiced?${q({ vendorId: v })}`);
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick label="Vendor" spec={VENDOR} value={v} onChange={setV} allLabel="All vendors" />
      </Card>
      <DataTable
        caption="Completed work not yet invoiced by vendors"
        exportName="Completed work not yet invoiced by vendors"
        rows={r.data}
        loading={r.isPending}
        error={r.error}
        rowKey={(x) => x.fulfillmentId}
        emptyTitle="Every completed purchase has been invoiced"
        columns={[
          { key: 'po', header: 'Purchase order', cell: (x) => x.purchaseOrderNumber },
          { key: 'v', header: 'Vendor', cell: (x) => names(x.vendorId) },
          { key: 'c', header: 'Completed', cell: (x) => formatDate(x.completedAtUtc), hideOnMobile: true },
          { key: 'q', header: 'Qty left', align: right, cell: (x) => x.remainingUninvoicedQuantity },
          {
            key: 'a',
            header: 'Actual cost',
            align: right,
            cell: (x) => money(x.verifiedActualCost, x.currencyCode),
          },
          {
            key: 'r',
            header: 'Accrual left',
            align: right,
            cell: (x) => money(x.remainingRecognizedAccrual, x.currencyCode),
          },
        ]}
      />
    </div>
  );
}

function Ledger({
  title,
  description,
  tabs,
}: {
  title: string;
  description: string;
  tabs: { value: string; label: string; show: boolean; node: () => React.ReactNode }[];
}) {
  const shown = tabs.filter((t) => t.show);
  const [tab, setTab] = useState(shown[0]?.value ?? '');
  const cur = shown.find((t) => t.value === tab) ?? shown[0];
  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        crumbs={[{ label: 'Finance workbench', to: '/finance' }]}
        description={description}
        actions={cur ? <PrintExportActions sourceLabel={cur.label} /> : null}
      />
      {!cur ? (
        <StatusMessage kind="denied" title={`You do not have permission to view ${title.toLowerCase()}`} />
      ) : (
        <>
          <Tabs
            label={title}
            value={cur.value}
            onChange={setTab}
            items={shown.map(({ value, label }) => ({ value, label }))}
          />
          <div key={cur.value}>{cur.node()}</div>
        </>
      )}
    </div>
  );
}

/** Receivables: ageing, open items, customer statement with credit exposure (finance.ar.view). */
export function ReceivablesPage() {
  const can = useFinCan();
  const ar = can('finance.ar.view');
  const names = useNames('customers', ar && can('master.customer.view'));
  return (
    <Ledger
      title="Receivables"
      description="What customers owe, from posted invoices and receipts. You see the customers your role covers."
      tabs={[
        { value: 'aging', label: 'Ageing', show: ar, node: () => <ArAgingTab names={names} /> },
        { value: 'open', label: 'Open items', show: ar, node: () => <ArOpenItemsTab names={names} /> },
        { value: 'stmt', label: 'Customer statement', show: ar, node: () => <CustomerStatementTab /> },
      ]}
    />
  );
}

/** Payables: ageing, open items, vendor statement (finance.ap_settlement.view); completed-uninvoiced (finance.ap.view). */
export function PayablesPage() {
  const can = useFinCan();
  const st = can('finance.ap_settlement.view');
  const names = useNames('vendors', (st || can('finance.ap.view')) && can('master.vendor.view'));
  return (
    <Ledger
      title="Payables"
      description="What is owed to vendors, from posted bills and payments. You see the vendors your role covers."
      tabs={[
        { value: 'aging', label: 'Ageing', show: st, node: () => <ApAgingTab names={names} /> },
        { value: 'open', label: 'Open items', show: st, node: () => <ApOpenItemsTab names={names} /> },
        { value: 'stmt', label: 'Vendor statement', show: st, node: () => <VendorStatementTab /> },
        {
          value: 'uninv',
          label: 'Completed, not invoiced',
          show: can('finance.ap.view'),
          node: () => <UninvoicedTab names={names} />,
        },
      ]}
    />
  );
}
