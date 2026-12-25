import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { ComboboxField } from '@/shared/ui/Combobox';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextField } from '@/shared/ui/Field';
import { ListPage, optionViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { useFinCan, useFinGet, words } from './finance-api';
import { useNames } from './finance-ui';
import {
  PERM,
  P,
  qs,
  type AdvanceRow,
  type Cheque,
  type ChequeDetail,
  type ChequeEvent,
} from './accounts-d-api';
import { Denied, Money, RowLink, StatusBadge, crumbs, useCompanyBanks } from './accounts-d-ui';
import { PrintExportActions, usePrintExport } from '@/features/documents/PrintButton';
import { DocumentHeader } from '@/shared/ui/DocumentHeader';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { ChequeSteps } from './ChequeSteps';

/**
 * Read-only registers (FE-INT-05-D): received cheques (CSE:320-337), issued cheques (VSE:318-336), customer
 * advances (CSE:165-182) and vendor advances (VSE:181-198). Actions that post a journal, settle AR/AP or change
 * tax facts (clear/bounce/replace/cancel, allocate, consume, transfer-restriction) are not offered until an
 * accountant signs off the posting rules (FIN-001). GAP-B adds the status-only cheque steps (ChequeSteps.tsx).
 */
const READ_ONLY =
  'Clearing, bouncing, replacing and cancelling cheques post to the ledger and wait for accountant sign-off (FIN-001). Custody, hand-over and presentation steps are recorded here; they post nothing.';
const ADV_READ_ONLY =
  'Read only. Applying an advance to an invoice or moving its restriction changes the ledger or needs a second approver, and waits for accountant sign-off (FIN-001).';

const RECEIVED = ['Received', 'Held', 'Presented', 'Cleared', 'Bounced', 'Returned', 'Replaced'];
const ISSUED = ['Issued', 'HandedOver', 'Presented', 'Cleared', 'Bounced', 'Replaced', 'Cancelled'];

function Events({ rows }: { rows: ChequeEvent[] }) {
  return (
    <Section title="History">
      <Card>
        <DataTable
          caption="Cheque history"
          rows={rows}
          rowKey={(e) => e.id}
          emptyTitle="No events yet"
          columns={[
            { key: 'd', header: 'Date', cell: (e) => e.eventDate },
            { key: 't', header: 'Event', cell: (e) => words(e.eventType) },
            { key: 'r', header: 'Bank reference', cell: (e) => d(e.bankReference), hideOnMobile: true },
            { key: 'c', header: 'Kept at', cell: (e) => d(e.custodyLocation), hideOnMobile: true },
            { key: 'n', header: 'Note', cell: (e) => d(e.notes) },
            { key: 'w', header: 'Recorded', cell: (e) => dt(e.createdAtUtc), hideOnMobile: true },
          ]}
        />
      </Card>
    </Section>
  );
}

/* ---------------- Received cheques ---------------- */

export function ReceivedChequesPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(PERM.receivedCheque);
  const [f, setF] = useState({ customerId: '', status: '', maturityTo: '' });
  const customer = useNames('customers', allowed);
  const q = useFinGet<Cheque[]>(`${P.receivedCheques}?${qs(f)}`, allowed);
  if (!allowed) return <Denied title="Cheques received" />;
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  return (
    <>
      <ListPage
        title="Cheques received"
        crumbs={crumbs}
        description={READ_ONLY}
        views={optionViews('Cheques received', [
          { value: '', label: 'All statuses' },
          ...RECEIVED.map((s) => ({ value: s, label: words(s) })),
        ])}
        view={f.status}
        onView={(v) => set('status')(v)}
        filterCount={[f.customerId, f.maturityTo].filter(Boolean).length}
        onClearFilters={() => {
          set('customerId')('');
          set('maturityTo')('');
        }}
        filters={
          <>
            <LookupPick
              label="Customer"
              spec={{ resource: 'customers', value: 'id' }}
              value={f.customerId}
              onChange={set('customerId')}
              allLabel="All customers"
            />

            <TextField
              label="Due on or before"
              type="date"
              value={f.maturityTo}
              onChange={(e) => set('maturityTo')(e.target.value)}
            />
          </>
        }
      >
        <DataTable
          caption="Cheques received"
          exportName="Cheques received"
          rows={q.data}
          loading={q.isPending}
          error={q.error}
          rowKey={(c) => c.id}
          onRowClick={(c) => void navigate({ to: '/finance/received-cheques/$id', params: { id: c.id } })}
          emptyTitle="No cheques received"
          columns={[
            {
              key: 'n',
              header: 'Cheque no.',
              cell: (c) => <RowLink to={`/finance/received-cheques/${c.id}`}>{c.chequeNumber}</RowLink>,
            },
            { key: 'c', header: 'Customer', cell: (c) => customer(c.customerId) },
            { key: 'b', header: 'Drawn on', cell: (c) => d(c.drawerBankName), hideOnMobile: true },
            { key: 'm', header: 'Due date', cell: (c) => c.maturityDate },
            {
              key: 'a',
              header: 'Amount',
              align: 'right',
              cell: (c) => <Money v={c.faceAmount} cur={c.currencyCode} />,
            },
            { key: 's', header: 'Status', cell: (c) => <StatusBadge s={c.status} /> },
          ]}
        />
      </ListPage>
    </>
  );
}

export function ReceivedChequePage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can(PERM.receivedCheque);
  const q = useFinGet<ChequeDetail>(`${P.receivedCheques}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const customer = useNames('customers', allowed);
  const banks = useCompanyBanks(allowed);
  if (!allowed) return <Denied title="Cheque received" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ instrument: c, events }) => (
          <>
            <PageHeader
              title={`Cheque ${c.chequeNumber}`}
              crumbs={[...crumbs, { label: 'Cheques received', to: '/finance/received-cheques' }]}
              meta={<StatusBadge s={c.status} />}
              description={READ_ONLY}
              actions={
                <>
                  <ChequeSteps cheque={c} side="received" />
                  <PrintExportActions sourceLabel={`Cheque ${c.chequeNumber}`} />
                </>
              }
            />
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Customer', value: customer(c.customerId) },
                  { label: 'Drawer', value: d(c.drawerName) },
                  { label: 'Drawn on', value: d(c.drawerBankName) },
                  { label: 'Drawer account', value: d(c.maskedBankAccountRef) },
                  { label: 'Amount', value: <Money v={c.faceAmount} cur={c.currencyCode} /> },
                  { label: 'Amount (AED)', value: <Money v={c.aedAmount} cur="AED" /> },
                  { label: 'Cheque date', value: c.issueDate },
                  { label: 'Received', value: d(c.receiptDate) },
                  { label: 'Due date', value: c.maturityDate },
                  { label: 'Kept at', value: d(c.custodyLocation) },
                  {
                    label: 'Deposited into',
                    value: c.depositBankAccountId ? banks.name(c.depositBankAccountId) : '—',
                  },
                  { label: 'Cleared on', value: d(c.clearedAtDate) },
                  ...(c.bounceReason ? [{ label: 'Bounce reason', value: c.bounceReason }] : []),
                  {
                    label: 'Accounting',
                    value:
                      c.recognitionModel === 'Memorandum'
                        ? 'Memo only until cleared'
                        : 'Recognised on receipt',
                  },
                ]}
              />
            </Card>
            <Events rows={events} />
          </>
        )}
      </Loadable>
    </div>
  );
}

/* ---------------- Issued cheques ---------------- */

const PAGE = 25;

export function IssuedChequesPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(PERM.issuedCheque);
  const banks = useCompanyBanks(allowed);
  const vendor = useNames('vendors', allowed);
  const [f, setF] = useState({
    vendorId: '',
    status: '',
    companyBankAccountId: '',
    maturityFrom: '',
    maturityTo: '',
    search: '',
  });
  const [page, setPage] = useState(1);
  const q = useFinGet<{ items: Cheque[]; totalCount: number }>(
    `${P.issuedCheques}?${qs({ ...f, page, pageSize: PAGE })}`,
    allowed,
  );
  if (!allowed) return <Denied title="Cheques issued" />;
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  return (
    <>
      <ListPage
        title="Cheques issued"
        crumbs={crumbs}
        description={READ_ONLY}
        views={optionViews('Cheques issued', [
          { value: '', label: 'All statuses' },
          ...ISSUED.map((s) => ({ value: s, label: words(s) })),
        ])}
        view={f.status}
        onView={(v) => set('status')(v)}
        search={f.search}
        onSearch={set('search')}
        searchPlaceholder="Cheque number or payee"
        filterCount={
          [f.vendorId, f.companyBankAccountId, f.maturityFrom, f.maturityTo].filter(Boolean).length
        }
        onClearFilters={() => {
          set('vendorId')('');
          set('companyBankAccountId')('');
          set('maturityFrom')('');
          set('maturityTo')('');
        }}
        filters={
          <>
            <LookupPick
              label="Vendor"
              spec={{ resource: 'vendors', value: 'id' }}
              value={f.vendorId}
              onChange={set('vendorId')}
              allLabel="All vendors"
            />
            <ComboboxField
              label="Bank account"
              options={[{ value: '', label: 'All accounts' }, ...banks.options]}
              value={f.companyBankAccountId}
              onChange={set('companyBankAccountId')}
            />

            <TextField
              label="Due from"
              type="date"
              value={f.maturityFrom}
              onChange={(e) => set('maturityFrom')(e.target.value)}
            />
            <TextField
              label="Due to"
              type="date"
              value={f.maturityTo}
              onChange={(e) => set('maturityTo')(e.target.value)}
            />
          </>
        }
      >
        <DataTable
          caption="Cheques issued"
          exportName="Cheques issued"
          rows={q.data?.items}
          loading={q.isPending}
          error={q.error}
          rowKey={(c) => c.id}
          onRowClick={(c) => void navigate({ to: '/finance/issued-cheques/$id', params: { id: c.id } })}
          emptyTitle="No cheques issued"
          columns={[
            {
              key: 'n',
              header: 'Cheque no.',
              cell: (c) => <RowLink to={`/finance/issued-cheques/${c.id}`}>{c.chequeNumber}</RowLink>,
            },
            { key: 'v', header: 'Vendor', cell: (c) => vendor(c.vendorId) },
            { key: 'p', header: 'Payee', cell: (c) => d(c.payeeName), hideOnMobile: true },
            {
              key: 'b',
              header: 'Bank account',
              cell: (c) => banks.name(c.companyBankAccountId),
              hideOnMobile: true,
            },
            { key: 'm', header: 'Due date', cell: (c) => c.maturityDate },
            {
              key: 'a',
              header: 'Amount',
              align: 'right',
              cell: (c) => <Money v={c.faceAmount} cur={c.currencyCode} />,
            },
            { key: 's', header: 'Status', cell: (c) => <StatusBadge s={c.status} /> },
          ]}
          footer={
            q.data && q.data.totalCount > PAGE ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
    </>
  );
}

export function IssuedChequePage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can(PERM.issuedCheque);
  const q = useFinGet<ChequeDetail>(`${P.issuedCheques}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const vendor = useNames('vendors', allowed);
  const banks = useCompanyBanks(allowed);
  if (!allowed) return <Denied title="Cheque issued" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ instrument: c, events }) => (
          <>
            <PageHeader
              title={`Cheque ${c.chequeNumber}`}
              crumbs={[...crumbs, { label: 'Cheques issued', to: '/finance/issued-cheques' }]}
              meta={<StatusBadge s={c.status} />}
              description={READ_ONLY}
              actions={
                <>
                  <ChequeSteps cheque={c} side="issued" />
                  <PrintExportActions sourceLabel={`Cheque ${c.chequeNumber}`} />
                </>
              }
            />
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Vendor', value: vendor(c.vendorId) },
                  { label: 'Payee', value: d(c.payeeName) },
                  { label: 'Bank account', value: banks.name(c.companyBankAccountId) },
                  { label: 'Amount', value: <Money v={c.faceAmount} cur={c.currencyCode} /> },
                  { label: 'Amount (AED)', value: <Money v={c.aedAmount} cur="AED" /> },
                  { label: 'Cheque date', value: c.issueDate },
                  { label: 'Handed over', value: d(c.handoverDate) },
                  { label: 'Due date', value: c.maturityDate },
                  { label: 'Kept at', value: d(c.custodyLocation) },
                  { label: 'Cleared on', value: d(c.clearedAtDate) },
                  ...(c.bounceReason ? [{ label: 'Bounce reason', value: c.bounceReason }] : []),
                  {
                    label: 'Accounting',
                    value:
                      c.recognitionModel === 'Memorandum' ? 'Memo only until cleared' : 'Recognised on issue',
                  },
                ]}
              />
            </Card>
            <Events rows={events} />
          </>
        )}
      </Loadable>
    </div>
  );
}

/* ---------------- Advances ---------------- */

type AdvSide = 'customer' | 'vendor';
const ADV = {
  customer: {
    title: 'Customer advances',
    one: 'Customer advance',
    route: '/finance/customer-advances',
    path: P.customerAdvances,
    perm: PERM.customerAdvance,
    partyKey: 'customerId',
    party: 'Customer',
    scopes: ['None', 'SalesOrder', 'Contract', 'Job'],
    scopeParam: 'scopeType',
  },
  vendor: {
    title: 'Vendor advances',
    one: 'Vendor advance',
    route: '/finance/vendor-advances',
    path: P.vendorAdvances,
    perm: PERM.vendorAdvance,
    partyKey: 'vendorId',
    party: 'Vendor',
    scopes: ['None', 'PurchaseOrder', 'Contract', 'Job', 'Project'],
    scopeParam: 'restrictionScopeType',
  },
} as const;

const scopeLabel = (s: unknown) => (!s || s === 'None' ? 'Any use' : words(s));

export const CustomerAdvancesPage = () => <AdvancesPage side="customer" />;
export const VendorAdvancesPage = () => <AdvancesPage side="vendor" />;
export const CustomerAdvancePage = () => <AdvancePage side="customer" />;
export const VendorAdvancePage = () => <AdvancePage side="vendor" />;

function AdvancesPage({ side }: { side: AdvSide }) {
  const k = ADV[side];
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can(k.perm);
  const [f, setF] = useState({ party: '', scope: '' });
  const party = useNames(side === 'customer' ? 'customers' : 'vendors', allowed);
  const q = useFinGet<AdvanceRow[]>(
    `${k.path}?${qs({ [k.partyKey]: f.party, [k.scopeParam]: f.scope })}`,
    allowed,
  );
  const printAction = usePrintRowAction<AdvanceRow>(
    side === 'customer' ? 'CUSTOMER_ADVANCE_VOUCHER' : 'VENDOR_ADVANCE_VOUCHER',
    (a) => a.id,
    (a) => `${k.one.toLowerCase()} ${party(side === 'customer' ? a.customerId : a.vendorId)}`,
  );
  if (!allowed) return <Denied title={k.title} />;
  const open = (id: string) =>
    side === 'customer'
      ? void navigate({ to: '/finance/customer-advances/$id', params: { id } })
      : void navigate({ to: '/finance/vendor-advances/$id', params: { id } });
  return (
    <>
      <ListPage
        title={k.title}
        crumbs={crumbs}
        description={ADV_READ_ONLY}
        filterCount={[f.party, f.scope].filter(Boolean).length}
        onClearFilters={() => {
          setF((o) => ({ ...o, party: '' }));
          setF((o) => ({ ...o, scope: '' }));
        }}
        filters={
          <>
            <LookupPick
              label={k.party}
              spec={{ resource: side === 'customer' ? 'customers' : 'vendors', value: 'id' }}
              value={f.party}
              onChange={(v) => setF((o) => ({ ...o, party: v }))}
              allLabel={`All ${k.party.toLowerCase()}s`}
            />
            <SelectField
              label="Restricted to"
              value={f.scope}
              onChange={(e) => setF((o) => ({ ...o, scope: e.target.value }))}
              options={[
                { value: '', label: 'All' },
                ...k.scopes.map((s) => ({ value: s, label: scopeLabel(s) })),
              ]}
            />
          </>
        }
      >
        <DataTable
          caption={k.title}
          exportName={k.title}
          rows={q.data}
          loading={q.isPending}
          error={q.error}
          rowKey={(a) => a.id}
          onRowClick={(a) => open(a.id)}
          emptyTitle={`No ${k.title.toLowerCase()}`}
          columns={[
            {
              key: 'p',
              header: k.party,
              cell: (a) => (
                <RowLink to={`${k.route}/${a.id}`}>
                  {party(side === 'customer' ? a.customerId : a.vendorId)}
                </RowLink>
              ),
            },
            { key: 't', header: 'Type', cell: (a) => words(a.advanceType) },
            {
              key: 'r',
              header: 'Restricted to',
              cell: (a) => scopeLabel(a.restrictionScopeType),
              hideOnMobile: true,
            },
            { key: 'd', header: 'Date', cell: (a) => a.effectiveDate },
            {
              key: 'o',
              header: 'Original',
              align: 'right',
              cell: (a) => <Money v={a.originalGrossAmount} cur={a.currencyCode} />,
              hideOnMobile: true,
            },
            {
              key: 'l',
              header: 'Left',
              align: 'right',
              cell: (a) => <Money v={a.remainingAmount} cur={a.currencyCode} />,
            },
            { key: 's', header: 'Status', cell: (a) => <StatusBadge s={a.status} /> },
            // Advances are read only here (no edit endpoint): Open and Print.
            actionsColumn<AdvanceRow>(
              (a) => `${k.one.toLowerCase()} ${party(side === 'customer' ? a.customerId : a.vendorId)}`,
              (a) => [{ kind: 'open', to: `${k.route}/$id`, params: { id: a.id } }, printAction(a)],
            ),
          ]}
        />
      </ListPage>
    </>
  );
}

interface AdvDetail {
  advance: AdvanceRow;
  allocations: { id: string; effectiveDate: string; allocatedAmount: number; status: string }[];
  restrictions: {
    id: string;
    fromScopeType: string;
    toScopeType: string;
    transferAmount: number;
    reason: string;
    createdAtUtc: string;
  }[];
}

function AdvancePage({ side }: { side: AdvSide }) {
  const k = ADV[side];
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can(k.perm);
  const q = useFinGet<AdvDetail>(`${k.path}/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const party = useNames(side === 'customer' ? 'customers' : 'vendors', allowed);
  const pe = usePrintExport({
    documents: [
      side === 'customer'
        ? { code: 'CUSTOMER_ADVANCE_VOUCHER', label: 'Advance voucher' }
        : { code: 'VENDOR_ADVANCE_VOUCHER', label: 'Advance voucher' },
    ],
    sourceResourceId: q.data?.advance.id,
    sourceLabel: k.one,
  });
  if (!allowed) return <Denied title={k.one} />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ advance: a, allocations = [], restrictions = [] }) => (
          <>
            <DocumentHeader
              back={{ to: k.route, label: k.title }}
              title={`${k.one} · ${party(side === 'customer' ? a.customerId : a.vendorId)}`}
              status={<StatusBadge s={a.status} />}
              subtitle={ADV_READ_ONLY}
              print={pe.printButton}
              moreBusy={pe.busy}
              more={pe.menuItems}
            />
            {pe.node}
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Type', value: words(a.advanceType) },
                  { label: 'Restricted to', value: scopeLabel(a.restrictionScopeType) },
                  { label: 'Date', value: a.effectiveDate },
                  {
                    label: 'Original amount',
                    value: <Money v={a.originalGrossAmount} cur={a.currencyCode} />,
                  },
                  { label: 'Applied to invoices', value: <Money v={a.appliedAmount} cur={a.currencyCode} /> },
                  { label: 'Refunded', value: <Money v={a.refundedAmount} cur={a.currencyCode} /> },
                  { label: 'Left', value: <Money v={a.remainingAmount} cur={a.currencyCode} /> },
                  { label: 'Left (AED)', value: <Money v={a.remainingAedAmount} cur="AED" /> },
                  { label: 'VAT charged on advance', value: a.isTaxableAdvance ? 'Yes' : 'No' },
                ]}
              />
            </Card>
            <Section title="Applied to invoices">
              <Card>
                <DataTable
                  caption="Applied to invoices"
                  rows={allocations}
                  rowKey={(x) => x.id}
                  emptyTitle="Not applied to any invoice yet"
                  columns={[
                    { key: 'd', header: 'Date', cell: (x) => x.effectiveDate },
                    { key: 's', header: 'Status', cell: (x) => <StatusBadge s={x.status} /> },
                    {
                      key: 'a',
                      header: 'Amount',
                      align: 'right',
                      cell: (x) => <Money v={x.allocatedAmount} cur={a.currencyCode} />,
                    },
                  ]}
                />
              </Card>
            </Section>
            <Section title="Restriction changes">
              <Card>
                <DataTable
                  caption="Restriction changes"
                  rows={restrictions}
                  rowKey={(x) => x.id}
                  emptyTitle="No changes"
                  columns={[
                    { key: 'w', header: 'When', cell: (x) => dt(x.createdAtUtc) },
                    { key: 'f', header: 'From', cell: (x) => scopeLabel(x.fromScopeType) },
                    { key: 't', header: 'To', cell: (x) => scopeLabel(x.toScopeType) },
                    { key: 'r', header: 'Reason', cell: (x) => d(x.reason) },
                    {
                      key: 'a',
                      header: 'Amount',
                      align: 'right',
                      cell: (x) => <Money v={x.transferAmount} cur={a.currencyCode} />,
                    },
                  ]}
                />
              </Card>
            </Section>
          </>
        )}
      </Loadable>
    </div>
  );
}
