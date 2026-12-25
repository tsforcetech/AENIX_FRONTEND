import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { SelectField, TextField } from '@/shared/ui/Field';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, d } from '@/features/ops-shared/ops-ui';
import { today } from '@/features/commercial/commercial-api';
import { aed, useFinCan, useFinGet, words } from './finance-api';
import { Amt, NeedInput, Totals, firstOfYear, right, useNames } from './finance-ui';
import { qs } from './accounts-d-api';
import { Money, StatusBadge } from './accounts-d-ui';
import {
  GAP_PATH,
  GAP_PERM,
  type AdvanceBalanceRow,
  type ApSettlementRec,
  type ArRevenueRec,
  type CustomerCollectionRow,
  type CustomerSettlementRec,
  type DeferredRow,
  type RealizedFxRow,
  type UnbilledRow,
} from './gap-b-api';

/**
 * GAP-B read-only report tabs for Financial reports (customer collections, advance balances, realised FX,
 * unbilled / deferred revenue) and the settlement reconciliation cards. Nothing here posts (FIN-001).
 * Amounts the server leaves empty show "—", never 0.
 */
const CUSTOMER = { resource: 'customers', value: 'id' } as const;
const ok = (from: string, to: string) => !!from && !!to && from <= to;

function Filters({ children }: { children: React.ReactNode }) {
  return <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{children}</Card>;
}

function DateRange({
  from,
  to,
  setFrom,
  setTo,
}: {
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
}) {
  return (
    <>
      <TextField label="From" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
      <TextField
        label="To"
        type="date"
        required
        value={to}
        onChange={(e) => setTo(e.target.value)}
        error={from && to && to < from ? 'The end date is before the start date.' : undefined}
      />
    </>
  );
}

export function CollectionsTab() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const [cust, setCust] = useState('');
  const customer = useNames('customers');
  const r = useFinGet<CustomerCollectionRow[]>(
    `${GAP_PATH.collections}?${qs({ fromDate: from, toDate: to, customerId: cust })}`,
    ok(from, to),
  );
  return (
    <div className="space-y-4">
      <Filters>
        <DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
      </Filters>
      {!ok(from, to) ? (
        <NeedInput text="Choose a valid date range." />
      ) : (
        <Loadable q={r}>
          {(rows) => (
            <DataTable
              caption="Customer collections"
              exportName="Customer collections"
              rows={rows}
              rowKey={(x) => `${x.customerId}-${x.currencyCode}`}
              emptyTitle="No collections in this range"
              columns={[
                { key: 'c', header: 'Customer', cell: (x) => customer(x.customerId) },
                { key: 'cur', header: 'Currency', cell: (x) => x.currencyCode, hideOnMobile: true },
                { key: 'g', header: 'Receipts', align: right, cell: (x) => aed(x.postedReceiptGross) },
                {
                  key: 'cb',
                  header: 'Cleared to bank',
                  align: right,
                  cell: (x) => aed(x.clearedCashBankAmount),
                  hideOnMobile: true,
                },
                {
                  key: 'pdc',
                  header: 'PDC pending',
                  align: right,
                  cell: (x) => aed(x.pendingPdcAmount),
                  hideOnMobile: true,
                },
                {
                  key: 'inv',
                  header: 'Applied to invoices',
                  align: right,
                  cell: (x) => aed(x.invoiceSettlementAmount),
                },
                {
                  key: 'adv',
                  header: 'Advances in / used',
                  align: right,
                  cell: (x) => `${aed(x.advanceReceived)} / ${aed(x.advanceApplied)}`,
                  hideOnMobile: true,
                },
                {
                  key: 'un',
                  header: 'Unallocated',
                  align: right,
                  cell: (x) => aed(x.unallocatedReceipt),
                  hideOnMobile: true,
                },
                {
                  key: 'ref',
                  header: 'Refunds / reversals',
                  align: right,
                  cell: (x) => `${aed(x.customerRefunds)} / ${aed(x.receiptReversals)}`,
                  hideOnMobile: true,
                },
                {
                  key: 'fx',
                  header: 'Realised FX (AED)',
                  align: right,
                  cell: (x) => <Amt v={x.realizedFxGainLossAed} />,
                  hideOnMobile: true,
                },
                { key: 'ar', header: 'AR left (AED)', align: right, cell: (x) => aed(x.remainingArAed) },
              ]}
            />
          )}
        </Loadable>
      )}
    </div>
  );
}

export function AdvanceBalancesTab() {
  const [cust, setCust] = useState('');
  const customer = useNames('customers');
  const r = useFinGet<AdvanceBalanceRow[]>(`${GAP_PATH.advanceBalances}?${qs({ customerId: cust })}`);
  return (
    <div className="space-y-4">
      <Filters>
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
      </Filters>
      <Loadable q={r}>
        {(rows) => (
          <DataTable
            caption="Customer advance balances"
            exportName="Advance balances"
            rows={rows}
            rowKey={(x) => x.advanceId}
            emptyTitle="No customer advances"
            columns={[
              { key: 'c', header: 'Customer', cell: (x) => customer(x.customerId) },
              { key: 'd', header: 'Date', cell: (x) => x.effectiveDate },
              { key: 't', header: 'Type', cell: (x) => words(x.advanceType), hideOnMobile: true },
              {
                key: 'r',
                header: 'Restricted to',
                cell: (x) =>
                  !x.restrictionScopeType || x.restrictionScopeType === 'None'
                    ? 'Any use'
                    : words(x.restrictionScopeType),
                hideOnMobile: true,
              },
              {
                key: 'o',
                header: 'Original',
                align: right,
                cell: (x) => <Money v={x.originalGrossAmount} cur={x.currencyCode} />,
                hideOnMobile: true,
              },
              {
                key: 'a',
                header: 'Applied',
                align: right,
                cell: (x) => <Money v={x.appliedAmount} cur={x.currencyCode} />,
                hideOnMobile: true,
              },
              {
                key: 'rf',
                header: 'Refunded',
                align: right,
                cell: (x) => <Money v={x.refundedAmount} cur={x.currencyCode} />,
                hideOnMobile: true,
              },
              {
                key: 'l',
                header: 'Left',
                align: right,
                cell: (x) => <Money v={x.remainingAmount} cur={x.currencyCode} />,
              },
              { key: 'la', header: 'Left (AED)', align: right, cell: (x) => aed(x.remainingAedAmount) },
              { key: 's', header: 'Status', cell: (x) => <StatusBadge s={x.status} /> },
            ]}
          />
        )}
      </Loadable>
    </div>
  );
}

export function RealizedFxTab() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const [cust, setCust] = useState('');
  const r = useFinGet<RealizedFxRow[]>(
    `${GAP_PATH.realizedFx}?${qs({ fromDate: from, toDate: to, customerId: cust })}`,
    ok(from, to),
  );
  return (
    <div className="space-y-4">
      <Filters>
        <DateRange from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
      </Filters>
      {!ok(from, to) ? (
        <NeedInput text="Choose a valid date range." />
      ) : (
        <Loadable q={r}>
          {(rows) => (
            <DataTable
              caption="Realised exchange differences"
              exportName="Realised FX"
              rows={rows}
              rowKey={(x) => x.factId}
              emptyTitle="No realised exchange differences in this range"
              columns={[
                { key: 'd', header: 'Date', cell: (x) => x.fxEffectiveDate },
                {
                  key: 'c',
                  header: 'Invoice / receipt currency',
                  cell: (x) => `${x.invoiceCurrencyCode} / ${x.receiptCurrencyCode}`,
                },
                {
                  key: 'f',
                  header: 'Settled (foreign)',
                  align: right,
                  cell: (x) => aed(x.foreignAmountSettled),
                },
                {
                  key: 'cc',
                  header: 'Carrying cleared (AED)',
                  align: right,
                  cell: (x) => aed(x.targetCarryingAedCleared),
                  hideOnMobile: true,
                },
                {
                  key: 'fa',
                  header: 'Funding (AED)',
                  align: right,
                  cell: (x) => aed(x.fundingAedAmount),
                  hideOnMobile: true,
                },
                {
                  key: 'r',
                  header: 'Rate',
                  align: right,
                  cell: (x) => (x.settlementFxRate == null ? '—' : String(x.settlementFxRate)),
                  hideOnMobile: true,
                },
                {
                  key: 'g',
                  header: 'Gain / loss (AED)',
                  align: right,
                  cell: (x) => <Amt v={x.realizedFxGainLossAed} />,
                },
                { key: 's', header: 'Status', cell: (x) => <StatusBadge s={x.status} /> },
              ]}
            />
          )}
        </Loadable>
      )}
    </div>
  );
}

export function RevenueRecognitionTab() {
  const [view, setView] = useState<'unbilled' | 'deferred'>('unbilled');
  const [cust, setCust] = useState('');
  const customer = useNames('customers');
  const unbilled = useFinGet<UnbilledRow[]>(
    `${GAP_PATH.unbilled}?${qs({ customerId: cust })}`,
    view === 'unbilled',
  );
  const deferred = useFinGet<DeferredRow[]>(
    `${GAP_PATH.deferred}?${qs({ customerId: cust })}`,
    view === 'deferred',
  );
  return (
    <div className="space-y-4">
      <Filters>
        <SelectField
          label="Show"
          value={view}
          onChange={(e) => setView(e.target.value === 'deferred' ? 'deferred' : 'unbilled')}
          options={[
            { value: 'unbilled', label: 'Unbilled revenue (earned, not invoiced)' },
            { value: 'deferred', label: 'Deferred revenue (invoiced, not earned)' },
          ]}
        />
        <LookupPick
          label="Customer"
          spec={CUSTOMER}
          value={cust}
          onChange={setCust}
          allLabel="All customers"
        />
      </Filters>
      <p className="text-body-s text-fg-muted">
        Read only. Recognising or earning revenue posts to the ledger and waits for accountant sign-off
        (FIN-001).
      </p>
      {view === 'unbilled' ? (
        <Loadable q={unbilled}>
          {(rows) => (
            <DataTable
              caption="Unbilled revenue"
              exportName="Unbilled revenue"
              rows={rows}
              rowKey={(x) => x.id}
              emptyTitle="No unbilled revenue"
              columns={[
                { key: 'c', header: 'Customer', cell: (x) => customer(x.customerId) },
                { key: 'd', header: 'Recognised on', cell: (x) => d(x.recognitionDate) },
                {
                  key: 'p',
                  header: 'Policy',
                  cell: (x) => words(x.recognitionPolicyCode) || '—',
                  hideOnMobile: true,
                },
                {
                  key: 'o',
                  header: 'Recognised',
                  align: right,
                  cell: (x) => <Money v={x.originalRecognizedAmount} cur={x.currencyCode} />,
                  hideOnMobile: true,
                },
                {
                  key: 'cl',
                  header: 'Invoiced',
                  align: right,
                  cell: (x) => <Money v={x.clearedAmount} cur={x.currencyCode} />,
                  hideOnMobile: true,
                },
                {
                  key: 'l',
                  header: 'Left',
                  align: right,
                  cell: (x) => <Money v={x.remainingAmount} cur={x.currencyCode} />,
                },
                { key: 'la', header: 'Left (AED)', align: right, cell: (x) => aed(x.remainingAedAmount) },
                { key: 's', header: 'Status', cell: (x) => <StatusBadge s={x.status} /> },
              ]}
            />
          )}
        </Loadable>
      ) : (
        <Loadable q={deferred}>
          {(rows) => (
            <DataTable
              caption="Deferred revenue"
              exportName="Deferred revenue"
              rows={rows}
              rowKey={(x) => x.id}
              emptyTitle="No deferred revenue"
              columns={[
                { key: 'c', header: 'Customer', cell: (x) => customer(x.customerId) },
                {
                  key: 'o',
                  header: 'Deferred',
                  align: right,
                  cell: (x) => <Money v={x.originalDeferredAmount} cur={x.currencyCode} />,
                  hideOnMobile: true,
                },
                {
                  key: 'e',
                  header: 'Earned',
                  align: right,
                  cell: (x) => <Money v={x.earnedAmount} cur={x.currencyCode} />,
                  hideOnMobile: true,
                },
                {
                  key: 'l',
                  header: 'Left',
                  align: right,
                  cell: (x) => <Money v={x.remainingAmount} cur={x.currencyCode} />,
                },
                { key: 'la', header: 'Left (AED)', align: right, cell: (x) => aed(x.remainingAedAmount) },
                { key: 's', header: 'Status', cell: (x) => <StatusBadge s={x.status} /> },
              ]}
            />
          )}
        </Loadable>
      )}
    </div>
  );
}

/** "a / b" for a sub-ledger and ledger pair. */
const pair = (a: unknown, b: unknown) => `${aed(a)} / ${aed(b)}`;

/** Settlement reconciliations for the Reconciliations tab (each gated by its own permission). */
export function SettlementReconciliations({ asOf }: { asOf: string }) {
  const can = useFinCan();
  const customer = useNames('customers', can(GAP_PERM.reconciliation));
  const recOk = !!asOf && can(GAP_PERM.reconciliation);
  const apOk = !!asOf && can(GAP_PERM.apSettlement);
  const ar = useFinGet<ArRevenueRec>(`${GAP_PATH.arRevenueRec}?${qs({ asOfDate: asOf })}`, recOk);
  const cs = useFinGet<CustomerSettlementRec>(
    `${GAP_PATH.customerSettlementRec}?${qs({ asOfDate: asOf })}`,
    recOk,
  );
  const ap = useFinGet<ApSettlementRec>(`${GAP_PATH.apSettlementRec}?${qs({ asOfDate: asOf })}`, apOk);
  return (
    <>
      {recOk ? (
        <Loadable q={ar}>
          {(x) => (
            <Totals
              title="Receivables and revenue control"
              ok={x.isReconciled}
              items={[
                { label: 'AR sub-ledger / ledger', value: pair(x.arSubledgerAed, x.arControlGlAed) },
                { label: 'AR difference', value: <Amt v={x.arDifferenceAed} /> },
                { label: 'Unbilled source / ledger', value: pair(x.unbilledSourceAed, x.unbilledGlAed) },
                { label: 'Unbilled difference', value: <Amt v={x.unbilledDifferenceAed} /> },
                { label: 'Deferred source / ledger', value: pair(x.deferredSourceAed, x.deferredGlAed) },
                { label: 'Deferred difference', value: <Amt v={x.deferredDifferenceAed} /> },
                { label: 'Output VAT facts / ledger', value: pair(x.outputVatFactsAed, x.outputVatGlAed) },
                { label: 'Output VAT difference', value: <Amt v={x.outputVatDifferenceAed} /> },
              ]}
            />
          )}
        </Loadable>
      ) : null}
      {recOk ? (
        <Loadable q={cs}>
          {(x) => (
            <>
              <Totals
                title="Customer settlement control"
                ok={x.isReconciled}
                items={[
                  { label: 'AR sub-ledger / ledger', value: pair(x.arSubledgerAed, x.arGlAed) },
                  {
                    label: 'Advances sub-ledger / ledger',
                    value: pair(x.advanceSubledgerAed, x.advanceGlAed),
                  },
                  { label: 'Customer credits', value: aed(x.customerCreditSubledgerAed) },
                  {
                    label: 'Recognised PDC sub-ledger / ledger',
                    value: pair(x.recognizedPdcSubledgerAed, x.recognizedPdcGlAed),
                  },
                  {
                    label: 'Realised FX sub-ledger / ledger',
                    value: pair(x.realizedFxSubledgerAed, x.realizedFxGlAed),
                  },
                ]}
              />
              {x.discrepancies.length ? (
                <DataTable
                  caption="Customer settlement differences (AED)"
                  rows={x.discrepancies}
                  rowKey={(r) => `${r.controlArea}-${r.accountRole}-${r.customerId ?? ''}-${r.currencyCode}`}
                  columns={[
                    { key: 'a', header: 'Area', cell: (r) => words(r.controlArea) },
                    { key: 'r', header: 'Role', cell: (r) => words(r.accountRole), hideOnMobile: true },
                    { key: 'c', header: 'Customer', cell: (r) => customer(r.customerId) },
                    { key: 'cur', header: 'Currency', cell: (r) => r.currencyCode, hideOnMobile: true },
                    { key: 's', header: 'Sub-ledger', align: right, cell: (r) => aed(r.subledgerAmountAed) },
                    { key: 'g', header: 'Ledger', align: right, cell: (r) => aed(r.glAmountAed) },
                    {
                      key: 'd',
                      header: 'Difference',
                      align: right,
                      cell: (r) => <Amt v={r.differenceAed} />,
                    },
                  ]}
                />
              ) : null}
            </>
          )}
        </Loadable>
      ) : null}
      {apOk ? (
        <Loadable q={ap}>
          {(x) => (
            <Totals
              title="Payables settlement control"
              ok={x.isReconciled}
              items={[
                {
                  label: 'AP open items / ledger',
                  value: pair(x.apOpenItemsAedTotal, x.apControlGlAedBalance),
                },
                { label: 'AP difference', value: <Amt v={x.apControlVarianceAed} /> },
                {
                  label: 'Vendor advances / ledger',
                  value: pair(x.vendorAdvancesAedTotal, x.vendorAdvanceGlAedBalance),
                },
                { label: 'Vendor advance difference', value: <Amt v={x.vendorAdvanceVarianceAed} /> },
                { label: 'Supplier credits', value: aed(x.supplierCreditBalancesAedTotal) },
                { label: 'Issued PDC outstanding', value: aed(x.issuedPdcOutstandingAedTotal) },
                { label: 'Bank and cash paid out', value: aed(x.bankAndCashFundingOutflowAedTotal) },
                { label: 'Realised FX', value: <Amt v={x.realizedFxNetAed} /> },
                { label: 'Reversed settlements', value: aed(x.reversedSettlementsAedTotal) },
                { label: 'Unallocated payments', value: aed(x.unallocatedPaymentsAedTotal) },
                { label: 'Orphaned references', value: d(x.orphanedReferenceCount) },
              ]}
            />
          )}
        </Loadable>
      ) : null}
    </>
  );
}
