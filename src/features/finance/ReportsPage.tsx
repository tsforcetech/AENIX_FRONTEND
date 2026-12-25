import { useState } from 'react';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import type { LookupSpec } from '@/features/master-data/registry';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, d } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, words } from './finance-api';
import { Amt, NeedInput, Totals, firstOfYear, right } from './finance-ui';
import { today } from '@/features/commercial/commercial-api';
import { PrintExportActions } from '@/features/documents/PrintButton';
import {
  AdvanceBalancesTab,
  CollectionsTab,
  RealizedFxTab,
  RevenueRecognitionTab,
  SettlementReconciliations,
} from './GapReports';
import { GAP_PERM } from './gap-b-api';

/**
 * Financial reports (FE-INT-05-B), read only. Source GeneralLedgerEndpoints.cs (GLE:446-490), AdvancedFinanceEndpoints.cs
 * (AFE:33-44, 460-471), CustomerSettlementEndpoints.cs (CSE:420-427); DTOs GeneralLedgerDtos.cs (GLD), AdvancedFinanceDtos.cs
 * (AFD), CustomerSettlementDtos.cs (CSD). Required dates are always sent (a missing one is a 400/500, API-ISS-017).
 */
const GL: LookupSpec = { resource: 'chart-of-accounts', value: 'id' };
const COST_CENTRE: LookupSpec = { resource: 'cost-centres', value: 'id' };

interface TbRow {
  glAccountId: string;
  accountCode: string;
  accountName: string;
  classification: string;
  openingDebitAed: number;
  openingCreditAed: number;
  periodDebitAed: number;
  periodCreditAed: number;
  closingDebitAed: number;
  closingCreditAed: number;
}
interface TrialBalance {
  fromDate: string;
  toDate: string;
  totalOpeningDebitAed: number;
  totalOpeningCreditAed: number;
  totalPeriodDebitAed: number;
  totalPeriodCreditAed: number;
  totalClosingDebitAed: number;
  totalClosingCreditAed: number;
  discrepancyAed: number;
  isBalanced: boolean;
  rows: TbRow[];
}
interface PnlLine {
  glAccountId: string;
  accountCode: string;
  accountName: string;
  section: string;
  amountAed: number;
  comparisonAmountAed?: number | null;
  varianceAed?: number | null;
}
interface Pnl {
  revenueAed: number;
  directCostAed: number;
  grossProfitAed: number;
  operatingExpensesAed: number;
  otherIncomeAed: number;
  otherExpensesAed: number;
  realizedFxNetAed: number;
  unrealizedFxNetAed: number;
  netProfitAed: number;
  comparisonNetProfitAed?: number | null;
  lines: PnlLine[];
}
interface BsLine {
  glAccountId: string;
  accountCode: string;
  accountName: string;
  classification: string;
  accountGroupName?: string | null;
  statementSection?: string | null;
  balanceAed: number;
}
interface BalanceSheet {
  totalAssetsAed: number;
  totalLiabilitiesAed: number;
  equityExcludingCurrentEarningsAed: number;
  currentYearEarningsAed: number;
  totalEquityAed: number;
  totalLiabilitiesAndEquityAed: number;
  differenceAed: number;
  isBalanced: boolean;
  lines: BsLine[];
}
interface GlStatement {
  accountCode: string;
  accountName: string;
  normalBalance: string;
  openingBalanceAed: number;
  periodDebitAed: number;
  periodCreditAed: number;
  closingBalanceAed: number;
  totalLineCount: number;
  lines: {
    journalId: string;
    journalNumber: string;
    accountingDate: string;
    sourceEventType: string;
    description?: string | null;
    debitAed: number;
    creditAed: number;
    runningBalanceAed: number;
  }[];
}
interface ControlRec {
  isFullyReconciled: boolean;
  items: {
    controlName: string;
    accountRole: string;
    controlGlBalanceAed: number;
    subledgerBalanceAed: number;
    differenceAed: number;
    isReconciled: boolean;
    notes?: string | null;
  }[];
}
interface VatRec {
  outputVatGlAed: number;
  outputVatFactsAed: number;
  recoverableInputVatGlAed: number;
  recoverableInputVatFactsAed: number;
  reverseChargeOutputFactsAed: number;
  reverseChargeInputFactsAed: number;
  settledVatAed: number;
  netVatPositionAed: number;
  timingDifferenceAed: number;
  unexplainedDifferenceAed: number;
  isReconciled: boolean;
}
interface FxRec {
  realizedFxGlNetAed: number;
  unrealizedFxGlNetAed: number;
  totalActiveRevaluationDeltaAed: number;
  isReconciled: boolean;
}
interface CashBank {
  companyBankAccountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  currencyCode: string;
  postedReceiptsAed: number;
  customerRefundsAed: number;
  receiptReversalsAed: number;
  clearedPdcAed: number;
  pendingPdcAed: number;
  bookBalanceAed: number;
}

const q = (o: Record<string, string>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  return p.toString();
};

function Range({
  from,
  to,
  setFrom,
  setTo,
  children,
}: {
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
  children?: React.ReactNode;
}) {
  return (
    <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      <TextField label="From" type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
      <TextField
        label="To"
        type="date"
        required
        value={to}
        onChange={(e) => setTo(e.target.value)}
        error={from && to && to < from ? 'The end date is before the start date.' : undefined}
      />
      {children}
    </Card>
  );
}

function AsOf({
  value,
  set,
  children,
}: {
  value: string;
  set: (v: string) => void;
  children?: React.ReactNode;
}) {
  return (
    <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      <TextField label="As of" type="date" required value={value} onChange={(e) => set(e.target.value)} />
      {children}
    </Card>
  );
}

const ok = (from: string, to: string) => !!from && !!to && from <= to;

function TrialBalanceTab() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const [zero, setZero] = useState(false);
  const r = useFinGet<TrialBalance>(
    `${FIN}/reports/trial-balance/summary?${q({ fromDate: from, toDate: to, includeZeroBalances: zero ? 'true' : '' })}`,
    ok(from, to),
  );
  return (
    <div className="space-y-4">
      <Range from={from} to={to} setFrom={setFrom} setTo={setTo}>
        <label className="flex items-center gap-2 self-end pb-2 text-body-s">
          <input type="checkbox" checked={zero} onChange={(e) => setZero(e.target.checked)} />
          Include accounts with zero balance
        </label>
      </Range>
      {!ok(from, to) ? (
        <NeedInput text="Choose a valid date range." />
      ) : (
        <Loadable q={r}>
          {(t) => (
            <>
              <Totals
                title="Trial balance"
                ok={t.isBalanced}
                okLabel="Balanced"
                badLabel={`Out by ${aed(t.discrepancyAed)}`}
                items={[
                  {
                    label: 'Opening Dr / Cr',
                    value: `${aed(t.totalOpeningDebitAed)} / ${aed(t.totalOpeningCreditAed)}`,
                  },
                  {
                    label: 'Period Dr / Cr',
                    value: `${aed(t.totalPeriodDebitAed)} / ${aed(t.totalPeriodCreditAed)}`,
                  },
                  {
                    label: 'Closing Dr / Cr',
                    value: `${aed(t.totalClosingDebitAed)} / ${aed(t.totalClosingCreditAed)}`,
                  },
                ]}
              />
              <DataTable
                caption="Trial balance (AED)"
                rows={t.rows}
                rowKey={(x) => x.glAccountId}
                emptyTitle="No balances in this range"
                columns={[
                  { key: 'a', header: 'Account', cell: (x) => `${x.accountCode} · ${x.accountName}` },
                  { key: 'c', header: 'Class', cell: (x) => x.classification, hideOnMobile: true },
                  {
                    key: 'od',
                    header: 'Opening Dr',
                    align: right,
                    hideOnMobile: true,
                    cell: (x) => aed(x.openingDebitAed),
                  },
                  {
                    key: 'oc',
                    header: 'Opening Cr',
                    align: right,
                    hideOnMobile: true,
                    cell: (x) => aed(x.openingCreditAed),
                  },
                  { key: 'pd', header: 'Period Dr', align: right, cell: (x) => aed(x.periodDebitAed) },
                  { key: 'pc', header: 'Period Cr', align: right, cell: (x) => aed(x.periodCreditAed) },
                  { key: 'cd', header: 'Closing Dr', align: right, cell: (x) => aed(x.closingDebitAed) },
                  { key: 'cc', header: 'Closing Cr', align: right, cell: (x) => aed(x.closingCreditAed) },
                ]}
              />
            </>
          )}
        </Loadable>
      )}
    </div>
  );
}

function PnlTab() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const [cf, setCf] = useState('');
  const [ct, setCt] = useState('');
  const [cc, setCc] = useState('');
  const cmp = ok(cf, ct);
  const r = useFinGet<Pnl>(
    `${FIN}/reports/profit-and-loss/summary?${q({
      fromDate: from,
      toDate: to,
      comparisonFromDate: cmp ? cf : '',
      comparisonToDate: cmp ? ct : '',
      costCentreId: cc,
    })}`,
    ok(from, to),
  );
  return (
    <div className="space-y-4">
      <Range from={from} to={to} setFrom={setFrom} setTo={setTo}>
        <LookupPick
          label="Cost centre"
          spec={COST_CENTRE}
          value={cc}
          onChange={setCc}
          allLabel="All cost centres"
        />
        <span />
        <TextField
          label="Compare from"
          type="date"
          hint="Optional: fill both to compare"
          value={cf}
          onChange={(e) => setCf(e.target.value)}
        />
        <TextField label="Compare to" type="date" value={ct} onChange={(e) => setCt(e.target.value)} />
      </Range>
      {!ok(from, to) ? (
        <NeedInput text="Choose a valid date range." />
      ) : (
        <Loadable q={r}>
          {(p) => (
            <>
              <Totals
                title="Profit and loss"
                items={[
                  { label: 'Revenue', value: aed(p.revenueAed) },
                  { label: 'Direct cost', value: aed(p.directCostAed) },
                  { label: 'Gross profit', value: <Amt v={p.grossProfitAed} /> },
                  { label: 'Operating expenses', value: aed(p.operatingExpensesAed) },
                  {
                    label: 'Other income / expenses',
                    value: `${aed(p.otherIncomeAed)} / ${aed(p.otherExpensesAed)}`,
                  },
                  {
                    label: 'FX realised / unrealised',
                    value: `${aed(p.realizedFxNetAed)} / ${aed(p.unrealizedFxNetAed)}`,
                  },
                  { label: 'Net profit', value: <Amt v={p.netProfitAed} /> },
                  ...(p.comparisonNetProfitAed != null
                    ? [{ label: 'Comparison net profit', value: <Amt v={p.comparisonNetProfitAed} /> }]
                    : []),
                ]}
              />
              <DataTable
                caption="Profit and loss lines (AED)"
                rows={p.lines}
                rowKey={(x) => `${x.section}-${x.glAccountId}`}
                emptyTitle="No income or expense in this range"
                columns={[
                  { key: 's', header: 'Section', cell: (x) => words(x.section) },
                  { key: 'a', header: 'Account', cell: (x) => `${x.accountCode} · ${x.accountName}` },
                  { key: 'm', header: 'Amount', align: right, cell: (x) => <Amt v={x.amountAed} /> },
                  ...(cmp
                    ? [
                        {
                          key: 'cmp',
                          header: 'Comparison',
                          align: right,
                          cell: (x: PnlLine) => aed(x.comparisonAmountAed),
                        },
                        {
                          key: 'var',
                          header: 'Variance',
                          align: right,
                          cell: (x: PnlLine) => <Amt v={x.varianceAed} />,
                        },
                      ]
                    : []),
                ]}
              />
            </>
          )}
        </Loadable>
      )}
    </div>
  );
}

function BalanceSheetTab() {
  const [asOf, setAsOf] = useState(today());
  const r = useFinGet<BalanceSheet>(`${FIN}/reports/balance-sheet?${q({ asOfDate: asOf })}`, !!asOf);
  return (
    <div className="space-y-4">
      <AsOf value={asOf} set={setAsOf} />
      {!asOf ? (
        <NeedInput text="Choose a date." />
      ) : (
        <Loadable q={r}>
          {(b) => (
            <>
              <Totals
                title="Balance sheet"
                ok={b.isBalanced}
                okLabel="Balanced"
                badLabel={`Out by ${aed(b.differenceAed)}`}
                items={[
                  { label: 'Total assets', value: aed(b.totalAssetsAed) },
                  { label: 'Total liabilities', value: aed(b.totalLiabilitiesAed) },
                  { label: 'Equity (before this year)', value: aed(b.equityExcludingCurrentEarningsAed) },
                  { label: 'Current year earnings', value: <Amt v={b.currentYearEarningsAed} /> },
                  { label: 'Total equity', value: aed(b.totalEquityAed) },
                  { label: 'Liabilities + equity', value: aed(b.totalLiabilitiesAndEquityAed) },
                ]}
              />
              <DataTable
                caption="Balance sheet lines (AED)"
                rows={b.lines}
                rowKey={(x) => x.glAccountId}
                emptyTitle="No balances at this date"
                columns={[
                  { key: 'c', header: 'Class', cell: (x) => x.classification },
                  { key: 'g', header: 'Group', cell: (x) => d(x.accountGroupName), hideOnMobile: true },
                  { key: 'a', header: 'Account', cell: (x) => `${x.accountCode} · ${x.accountName}` },
                  { key: 'b', header: 'Balance', align: right, cell: (x) => <Amt v={x.balanceAed} /> },
                ]}
              />
            </>
          )}
        </Loadable>
      )}
    </div>
  );
}

const STMT_PAGE = 100;
function AccountStatementTab() {
  const can = useFinCan();
  const [acc, setAcc] = useState('');
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const [page, setPage] = useState(1);
  const ready = !!acc && !!to && (!from || from <= to);
  const r = useFinGet<GlStatement>(
    acc
      ? `${FIN}/reports/general-ledger/${encodeURIComponent(acc)}/statement?${q({
          fromDate: from,
          toDate: to,
          page: String(page),
          pageSize: String(STMT_PAGE),
        })}`
      : '',
    ready && can('finance.journal.view'),
  );
  if (!can('finance.journal.view'))
    return <StatusMessage kind="denied" title="You do not have permission to view account statements" />;
  return (
    <div className="space-y-4">
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <LookupPick
          label="Account"
          required
          spec={GL}
          value={acc}
          onChange={(v) => {
            setPage(1);
            setAcc(v);
          }}
        />
        <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label="To" type="date" required value={to} onChange={(e) => setTo(e.target.value)} />
      </Card>
      {!ready ? (
        <NeedInput text="Choose an account and the dates." />
      ) : (
        <Loadable q={r}>
          {(s) => (
            <>
              <Totals
                title={`${s.accountCode} · ${s.accountName}`}
                items={[
                  { label: 'Normal balance', value: s.normalBalance },
                  { label: 'Opening', value: <Amt v={s.openingBalanceAed} /> },
                  {
                    label: 'Debits / Credits',
                    value: `${aed(s.periodDebitAed)} / ${aed(s.periodCreditAed)}`,
                  },
                  { label: 'Closing', value: <Amt v={s.closingBalanceAed} /> },
                ]}
              />
              <DataTable
                caption="Account statement lines (AED)"
                rows={s.lines}
                rowKey={(x) => `${x.journalId}-${x.journalNumber}-${x.runningBalanceAed}`}
                emptyTitle="No postings in this range"
                columns={[
                  { key: 'd', header: 'Date', cell: (x) => x.accountingDate },
                  { key: 'j', header: 'Journal', cell: (x) => x.journalNumber },
                  { key: 's', header: 'Source', cell: (x) => words(x.sourceEventType), hideOnMobile: true },
                  { key: 'x', header: 'Description', cell: (x) => d(x.description), hideOnMobile: true },
                  {
                    key: 'dr',
                    header: 'Debit',
                    align: right,
                    cell: (x) => (x.debitAed ? aed(x.debitAed) : ''),
                  },
                  {
                    key: 'cr',
                    header: 'Credit',
                    align: right,
                    cell: (x) => (x.creditAed ? aed(x.creditAed) : ''),
                  },
                  { key: 'b', header: 'Balance', align: right, cell: (x) => <Amt v={x.runningBalanceAed} /> },
                ]}
                footer={
                  s.totalLineCount > STMT_PAGE ? (
                    <Pagination
                      page={page}
                      pageSize={STMT_PAGE}
                      total={s.totalLineCount}
                      onPageChange={setPage}
                    />
                  ) : null
                }
              />
            </>
          )}
        </Loadable>
      )}
    </div>
  );
}

function ReconciliationTab() {
  const can = useFinCan();
  const [asOf, setAsOf] = useState(today());
  const ctl = useFinGet<ControlRec>(
    `${FIN}/reports/control-reconciliation/comprehensive?${q({ asOfDate: asOf })}`,
    !!asOf && can('finance.reconciliation.view'),
  );
  const vat = useFinGet<VatRec>(
    `${FIN}/reports/vat-reconciliation?${q({ asOfDate: asOf })}`,
    !!asOf && can('finance.vat.view'),
  );
  const fx = useFinGet<FxRec>(
    `${FIN}/reports/fx-reconciliation?${q({ asOfDate: asOf })}`,
    !!asOf && can('finance.statement.view'),
  );
  return (
    <div className="space-y-4">
      <AsOf value={asOf} set={setAsOf} />
      {!asOf ? <NeedInput text="Choose a date." /> : null}
      {asOf && can('finance.reconciliation.view') ? (
        <Loadable q={ctl}>
          {(c) => (
            <DataTable
              caption={`Control accounts — ${c.isFullyReconciled ? 'all reconciled' : 'differences found'}`}
              rows={c.items}
              rowKey={(x) => x.controlName}
              columns={[
                { key: 'n', header: 'Control', cell: (x) => x.controlName },
                { key: 'g', header: 'Ledger (AED)', align: right, cell: (x) => aed(x.controlGlBalanceAed) },
                {
                  key: 's',
                  header: 'Sub-ledger (AED)',
                  align: right,
                  cell: (x) => aed(x.subledgerBalanceAed),
                },
                { key: 'd', header: 'Difference', align: right, cell: (x) => <Amt v={x.differenceAed} /> },
                {
                  key: 'ok',
                  header: 'Status',
                  cell: (x) => (x.isReconciled ? 'Reconciled' : `Check${x.notes ? `: ${x.notes}` : ''}`),
                },
              ]}
            />
          )}
        </Loadable>
      ) : null}
      {asOf && can('finance.vat.view') ? (
        <Loadable q={vat}>
          {(v) => (
            <Totals
              title="VAT control"
              ok={v.isReconciled}
              items={[
                {
                  label: 'Output VAT ledger / facts',
                  value: `${aed(v.outputVatGlAed)} / ${aed(v.outputVatFactsAed)}`,
                },
                {
                  label: 'Input VAT ledger / facts',
                  value: `${aed(v.recoverableInputVatGlAed)} / ${aed(v.recoverableInputVatFactsAed)}`,
                },
                {
                  label: 'Reverse charge out / in',
                  value: `${aed(v.reverseChargeOutputFactsAed)} / ${aed(v.reverseChargeInputFactsAed)}`,
                },
                { label: 'Settled VAT', value: aed(v.settledVatAed) },
                { label: 'Net VAT position', value: <Amt v={v.netVatPositionAed} /> },
                {
                  label: 'Timing / unexplained difference',
                  value: `${aed(v.timingDifferenceAed)} / ${aed(v.unexplainedDifferenceAed)}`,
                },
              ]}
            />
          )}
        </Loadable>
      ) : null}
      {asOf && can('finance.statement.view') ? (
        <Loadable q={fx}>
          {(f) => (
            <Totals
              title="Foreign exchange control"
              ok={f.isReconciled}
              items={[
                { label: 'Realised FX (ledger)', value: <Amt v={f.realizedFxGlNetAed} /> },
                { label: 'Unrealised FX (ledger)', value: <Amt v={f.unrealizedFxGlNetAed} /> },
                { label: 'Active revaluations', value: <Amt v={f.totalActiveRevaluationDeltaAed} /> },
              ]}
            />
          )}
        </Loadable>
      ) : null}
      {asOf ? <SettlementReconciliations asOf={asOf} /> : null}
    </div>
  );
}

function CashBankTab() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(today());
  const r = useFinGet<CashBank[]>(
    `${FIN}/reports/cash-bank-funding?${q({ fromDate: from, toDate: to })}`,
    ok(from, to),
  );
  return (
    <div className="space-y-4">
      <Range from={from} to={to} setFrom={setFrom} setTo={setTo} />
      {!ok(from, to) ? (
        <NeedInput text="Choose a valid date range." />
      ) : (
        <Loadable q={r}>
          {(rows) => (
            <DataTable
              caption="Cash and bank accounts (AED)"
              rows={rows}
              rowKey={(x) => x.companyBankAccountId}
              emptyTitle="No bank or cash accounts"
              columns={[
                { key: 'a', header: 'Account', cell: (x) => `${x.accountCode} · ${x.accountName}` },
                {
                  key: 't',
                  header: 'Type',
                  cell: (x) => `${words(x.accountType)} · ${x.currencyCode}`,
                  hideOnMobile: true,
                },
                { key: 'r', header: 'Receipts', align: right, cell: (x) => aed(x.postedReceiptsAed) },
                {
                  key: 'f',
                  header: 'Refunds',
                  align: right,
                  cell: (x) => aed(x.customerRefundsAed),
                  hideOnMobile: true,
                },
                {
                  key: 'v',
                  header: 'Reversals',
                  align: right,
                  cell: (x) => aed(x.receiptReversalsAed),
                  hideOnMobile: true,
                },
                {
                  key: 'pc',
                  header: 'PDC cleared',
                  align: right,
                  cell: (x) => aed(x.clearedPdcAed),
                  hideOnMobile: true,
                },
                { key: 'pp', header: 'PDC pending', align: right, cell: (x) => aed(x.pendingPdcAed) },
                { key: 'b', header: 'Book balance', align: right, cell: (x) => <Amt v={x.bookBalanceAed} /> },
              ]}
            />
          )}
        </Loadable>
      )}
    </div>
  );
}

const TABS = [
  { value: 'tb', label: 'Trial balance', perm: 'finance.statement.view', C: TrialBalanceTab },
  { value: 'pnl', label: 'Profit & loss', perm: 'finance.statement.view', C: PnlTab },
  { value: 'bs', label: 'Balance sheet', perm: 'finance.statement.view', C: BalanceSheetTab },
  { value: 'gl', label: 'Account statement', perm: 'finance.journal.view', C: AccountStatementTab },
  { value: 'rec', label: 'Reconciliations', perm: 'finance.reconciliation.view', C: ReconciliationTab },
  { value: 'cash', label: 'Cash & bank', perm: 'finance.collection.view', C: CashBankTab },
  { value: 'coll', label: 'Collections', perm: GAP_PERM.collections, C: CollectionsTab },
  { value: 'adv', label: 'Advance balances', perm: GAP_PERM.advanceBalances, C: AdvanceBalancesTab },
  { value: 'fx', label: 'Realised FX', perm: GAP_PERM.realizedFx, C: RealizedFxTab },
  { value: 'rev', label: 'Unbilled & deferred', perm: GAP_PERM.revenue, C: RevenueRecognitionTab },
] as const;

export const REPORT_PERMS = [...new Set(TABS.map((t) => t.perm)), 'finance.vat.view', GAP_PERM.apSettlement];

/**
 * Financial reports: trial balance, P&L, balance sheet, account statement, reconciliations, cash & bank, and
 * (GAP-B) customer collections, advance balances, realised FX, unbilled & deferred revenue.
 */
export function ReportsPage() {
  const can = useFinCan();
  const tabs = TABS.filter(
    (t) =>
      can(t.perm) ||
      (t.value === 'rec' &&
        (can('finance.vat.view') || can('finance.statement.view') || can(GAP_PERM.apSettlement))),
  );
  const [tab, setTab] = useState<string>(tabs[0]?.value ?? '');
  const cur = tabs.find((t) => t.value === tab) ?? tabs[0];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Financial reports"
        crumbs={[{ label: 'Finance workbench', to: '/finance' }]}
        description="Built from posted journals only. All amounts are in AED."
        actions={cur ? <PrintExportActions sourceLabel={cur.label} /> : null}
      />
      {!cur ? (
        <StatusMessage kind="denied" title="You do not have permission to view financial reports" />
      ) : (
        <>
          <Tabs
            label="Reports"
            value={cur.value}
            onChange={setTab}
            items={tabs.map(({ value, label }) => ({ value, label }))}
          />
          <cur.C key={cur.value} />
        </>
      )}
    </div>
  );
}
