import { useNavigate, useParams } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { decisionIcon } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ComboboxField } from '@/shared/ui/Combobox';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { today } from '@/features/commercial/commercial-api';
import { LineGrid, checkLines, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import { FIN, aed, useFinCan, useFinGet, useFinWrite, type Journal, type JournalLine } from './finance-api';
import type { Row } from '@/features/ops-shared/ops-ui';
import {
  PERM,
  P,
  REC_OPEN,
  cents,
  qs,
  type RecDetail,
  type RecSession,
  type StatementLine,
} from './accounts-d-api';
import {
  ConfirmDialog,
  Denied,
  FormDialog,
  Money,
  Problem,
  RowLink,
  SodNote,
  StatusBadge,
  crumbs,
  formGrid,
  nul,
  useCompanyBanks,
  useIsMe,
  type ConfirmSpec,
} from './accounts-d-ui';
import { PrintExportActions, usePrintColumn } from '@/features/documents/PrintButton';

/**
 * Bank statements and reconciliation (AFE:171-355, BRS). Import statements, list statement lines, start a
 * reconciliation, find suggestions, match and undo matches, approve (not the preparer, BRS:603), close and
 * reopen. Every session action sends the session's concurrency stamp (BRS:599 throws on a missing one).
 * Bank adjustments post a journal (BRS:505-589) and are FIN-001: not offered.
 */
const PAGE = 50;
const MATCH = ['Unmatched', 'PartiallyMatched', 'Matched', 'Adjusted'];
const MATCH_LABEL: Record<string, string> = {
  Unmatched: 'Unmatched',
  PartiallyMatched: 'Part matched',
  Matched: 'Matched',
  Adjusted: 'Adjusted',
};

/** Money in / out cells: Credit on the bank statement is money in. */
const inOut = (l: StatementLine, dir: 'Credit' | 'Debit') =>
  l.direction === dir ? <Money v={l.amount} /> : <span className="text-fg-muted">—</span>;

/* ---------------- Statement lines + import ---------------- */

export function BankStatementsPage() {
  const can = useFinCan();
  const allowed = can(PERM.bankRec.view);
  const banks = useCompanyBanks(allowed);
  const [f, setF] = useState({ companyBankAccountId: '', matchStatus: '' });
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const q = useFinGet<{ items: StatementLine[]; totalCount: number }>(
    `${P.bankRec}/statement-lines?${qs({ ...f, page, pageSize: PAGE })}`,
    allowed,
  );
  if (!allowed) return <Denied title="Bank statements" />;
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  return (
    <>
      <ListPage
        title="Bank statements"
        crumbs={crumbs}
        description="Lines imported from your bank statements and how much of each is matched to the ledger."
        newLabel="Import statement"
        onNew={can(PERM.bankRec.import) ? () => setImporting(true) : undefined}
        filterCount={[f.companyBankAccountId, f.matchStatus].filter(Boolean).length}
        onClearFilters={() => {
          set('companyBankAccountId')('');
          set('matchStatus')('');
        }}
        filters={
          <>
            <ComboboxField
              label="Bank account"
              options={[{ value: '', label: 'All accounts' }, ...banks.options]}
              value={f.companyBankAccountId}
              onChange={set('companyBankAccountId')}
            />
            <SelectField
              label="Matching"
              value={f.matchStatus}
              onChange={(e) => set('matchStatus')(e.target.value)}
              options={[
                { value: '', label: 'All lines' },
                ...MATCH.map((s) => ({ value: s, label: MATCH_LABEL[s] ?? s })),
              ]}
            />
          </>
        }
      >
        <DataTable
          caption="Bank statement lines"
          exportName="Bank statement lines"
          rows={q.data?.items}
          loading={q.isPending}
          error={q.error}
          rowKey={(l) => l.id}
          emptyTitle="No statement lines"
          emptyDescription="Import a bank statement to start reconciling."
          columns={[
            { key: 'dt', header: 'Date', cell: (l) => l.transactionDate },
            {
              key: 'b',
              header: 'Bank account',
              cell: (l) => banks.name(l.companyBankAccountId),
              hideOnMobile: true,
            },
            { key: 'r', header: 'Reference', cell: (l) => d(l.bankReference) },
            { key: 'ds', header: 'Description', cell: (l) => d(l.description), hideOnMobile: true },
            { key: 'in', header: 'Money in', align: 'right', cell: (l) => inOut(l, 'Credit') },
            { key: 'out', header: 'Money out', align: 'right', cell: (l) => inOut(l, 'Debit') },
            {
              key: 'rem',
              header: 'Not matched',
              align: 'right',
              cell: (l) => <Money v={l.remainingAmount} />,
            },
            { key: 'st', header: 'Matching', cell: (l) => <StatusBadge s={l.matchStatus} /> },
          ]}
          footer={
            q.data && q.data.totalCount > PAGE ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      <StatementImports bankId={f.companyBankAccountId} name={banks.name} />
      {importing ? <ImportForm onClose={() => setImporting(false)} /> : null}
    </>
  );
}

/* ---------------- Imported statements (BE-058) ---------------- */

/** BankStatementImportSummaryDto. */
interface StatementImport extends Row {
  id: string;
  companyBankAccountId: string;
  statementNumber: string;
  periodFrom: string;
  periodTo: string;
  currencyCode: string;
  openingBalance: number;
  closingBalance: number;
  computedClosingBalance: number;
  rowCount: number;
  matchedLineCount: number;
  unmatchedLineCount: number;
  status: string;
  createdAtUtc: string;
}

/** GET /bank-reconciliation/statements (paged; filtered by bank account like the lines below it). */
function StatementImports({ bankId, name }: { bankId: string; name: (id: unknown) => string }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const q = useFinGet<{ items: StatementImport[]; totalCount: number }>(
    `${P.bankRec}/statements?${qs({ companyBankAccountId: bankId, page, pageSize: 10 })}`,
  );
  return (
    <Section title="Imported statements">
      <Card>
        <DataTable
          caption="Imported statements"
          rows={q.data?.items}
          loading={q.isPending}
          error={q.error}
          rowKey={(s) => s.id}
          onRowClick={(s) => void navigate({ to: '/finance/bank-statements/$id', params: { id: s.id } })}
          emptyTitle="No statements imported yet"
          columns={[
            {
              key: 'n',
              header: 'Statement',
              cell: (s) => <RowLink to={`/finance/bank-statements/${s.id}`}>{s.statementNumber}</RowLink>,
            },
            {
              key: 'b',
              header: 'Bank account',
              cell: (s) => name(s.companyBankAccountId),
              hideOnMobile: true,
            },
            { key: 'p', header: 'Period', cell: (s) => `${s.periodFrom} – ${s.periodTo}` },
            {
              key: 'c',
              header: 'Closing balance',
              align: 'right',
              cell: (s) => <Money v={s.closingBalance} cur={s.currencyCode} />,
            },
            {
              key: 'm',
              header: 'Matched',
              cell: (s) => `${s.matchedLineCount} of ${s.rowCount}`,
              hideOnMobile: true,
            },
            { key: 'st', header: 'Status', cell: (s) => <StatusBadge s={s.status} /> },
          ]}
          footer={
            q.data && q.data.totalCount > 10 ? (
              <Pagination page={page} pageSize={10} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </Card>
    </Section>
  );
}

/** GET /bank-reconciliation/statements/{importId}: the statement's totals and its lines. */
export function BankStatementPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can(PERM.bankRec.view);
  const banks = useCompanyBanks(allowed);
  const q = useFinGet<{ import: StatementImport; lines: StatementLine[] }>(
    `${P.bankRec}/statements/${encodeURIComponent(String(id ?? ''))}`,
    allowed,
  );
  if (!allowed) return <Denied title="Bank statement" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ import: s, lines }) => (
          <>
            <PageHeader
              title={`Statement ${s.statementNumber}`}
              crumbs={[...crumbs, { label: 'Bank statements', to: '/finance/bank-statements' }]}
              description={banks.name(s.companyBankAccountId)}
              meta={<StatusBadge s={s.status} />}
            />
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Period', value: `${s.periodFrom} – ${s.periodTo}` },
                  { label: 'Opening balance', value: <Money v={s.openingBalance} cur={s.currencyCode} /> },
                  { label: 'Closing balance', value: <Money v={s.closingBalance} cur={s.currencyCode} /> },
                  {
                    label: 'Closing from the lines',
                    value: <Money v={s.computedClosingBalance} cur={s.currencyCode} />,
                  },
                  { label: 'Lines', value: `${s.rowCount} (${s.unmatchedLineCount} not matched)` },
                  { label: 'Imported', value: dt(s.createdAtUtc) },
                ]}
              />
            </Card>
            <Section title={`Lines (${lines.length})`}>
              <Card>
                <DataTable
                  caption="Statement lines"
                  exportName={`Statement ${s.statementNumber}`}
                  rows={lines}
                  rowKey={(l) => l.id}
                  emptyTitle="No lines"
                  columns={[
                    { key: 'dt', header: 'Date', cell: (l) => l.transactionDate },
                    { key: 'r', header: 'Reference', cell: (l) => d(l.bankReference) },
                    { key: 'ds', header: 'Description', cell: (l) => d(l.description), hideOnMobile: true },
                    { key: 'in', header: 'Money in', align: 'right', cell: (l) => inOut(l, 'Credit') },
                    { key: 'out', header: 'Money out', align: 'right', cell: (l) => inOut(l, 'Debit') },
                    { key: 'st', header: 'Matching', cell: (l) => <StatusBadge s={l.matchStatus} /> },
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

const LINE_COLS: GridCol[] = [
  { key: 'transactionDate', label: 'Date', kind: 'date', required: true, width: '14%' },
  { key: 'valueDate', label: 'Value date', kind: 'date', width: '14%' },
  { key: 'bankReference', label: 'Reference', width: '14%' },
  { key: 'description', label: 'Description', width: '26%' },
  {
    key: 'direction',
    label: 'In / out',
    kind: 'pick',
    required: true,
    options: [
      { value: 'Credit', label: 'Money in' },
      { value: 'Debit', label: 'Money out' },
    ],
    width: '14%',
  },
  { key: 'amount', label: 'Amount', kind: 'number', required: true, width: '12%' },
];
const BLANK: GridValue = {
  transactionDate: today(),
  valueDate: '',
  bankReference: '',
  description: '',
  direction: 'Credit',
  amount: '',
};

/** Rows pasted from a spreadsheet or CSV (TransactionDate,ValueDate,BankReference,Description,Direction,Amount). */
export function parseStatementCsv(text: string): { rows: GridValue[]; error?: string } {
  const rows: GridValue[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const [i, raw] of lines.entries()) {
    if (/^transactiondate/i.test(raw)) continue;
    const c = raw.split(raw.includes('\t') ? '\t' : ',').map((x) => x.trim());
    if (c.length < 6)
      return {
        rows,
        error: `Row ${i + 1} needs 6 columns: date, value date, reference, description, direction, amount.`,
      };
    const dir = /^(credit|cr|in)$/i.test(c[4] ?? '')
      ? 'Credit'
      : /^(debit|dr|out)$/i.test(c[4] ?? '')
        ? 'Debit'
        : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0] ?? ''))
      return { rows, error: `Row ${i + 1}: the date must look like 2026-12-31.` };
    if (!dir) return { rows, error: `Row ${i + 1}: the direction must be Credit or Debit.` };
    const amt = Number(c[5]);
    if (!(amt > 0)) return { rows, error: `Row ${i + 1}: the amount must be a positive number.` };
    rows.push({
      transactionDate: c[0] ?? '',
      valueDate: c[1] ?? '',
      bankReference: c[2] ?? '',
      description: c[3] ?? '',
      direction: dir,
      amount: String(amt),
    });
  }
  return { rows, error: rows.length ? undefined : 'No rows found.' };
}

/** ImportBankStatementRequest (AFD:121-130). Lines are always sent as rows, so the client can check them first. */
function ImportForm({ onClose }: { onClose: () => void }) {
  const w = useFinWrite();
  const toast = useToast();
  const banks = useCompanyBanks();
  const [h, setH] = useState({
    companyBankAccountId: '',
    statementNumber: '',
    periodFrom: '',
    periodTo: today(),
    openingBalance: '',
    closingBalance: '',
  });
  const [rows, setRows] = useState<GridValue[]>([{ ...BLANK }]);
  const [paste, setPaste] = useState('');
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const bank = banks.get(h.companyBankAccountId);
  const net = rows.reduce((s, r) => s + (r.direction === 'Credit' ? 1 : -1) * cents(r.amount), 0);
  const computed = (cents(h.openingBalance) + net) / 100;
  const hasBalances = h.openingBalance.trim() !== '' && h.closingBalance.trim() !== '';
  const agrees = hasBalances && cents(computed) === cents(h.closingBalance);
  const submit = () => {
    const errs = checkLines(rows, LINE_COLS, ['amount']);
    setErrors(errs);
    const p = !h.companyBankAccountId
      ? 'Choose the bank account.'
      : !h.statementNumber.trim()
        ? 'Enter the statement number.'
        : !h.periodFrom || !h.periodTo
          ? 'Enter the statement period.'
          : h.periodTo < h.periodFrom
            ? 'The period ends before it starts.'
            : !hasBalances
              ? 'Enter the opening and closing balances.'
              : !agrees
                ? `Opening balance plus the lines gives ${aed(computed)}, not the closing balance ${aed(h.closingBalance)}. Check the lines.`
                : undefined;
    setProblem(p);
    if (p || Object.keys(errs).length) return;
    w.mutate(
      {
        method: 'post',
        path: `${P.bankRec}/statements/import`,
        body: {
          companyBankAccountId: h.companyBankAccountId,
          statementNumber: h.statementNumber.trim(),
          periodFrom: h.periodFrom,
          periodTo: h.periodTo,
          currencyCode: bank?.currencyCode ?? 'AED',
          openingBalance: Number(h.openingBalance),
          closingBalance: Number(h.closingBalance),
          lines: rows.map((r) => ({
            transactionDate: r.transactionDate,
            valueDate: nul(r.valueDate ?? ''),
            bankReference: nul(r.bankReference ?? ''),
            description: nul(r.description ?? ''),
            direction: r.direction,
            amount: Number(r.amount),
            runningBalance: null,
          })),
          csvContent: null,
        },
      },
      {
        onSuccess: () => {
          toast({ title: `Statement imported: ${rows.length} line${rows.length === 1 ? '' : 's'}` });
          onClose();
        },
      },
    );
  };
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Import a bank statement"
      description="Enter or paste the statement lines. The opening balance plus the lines must equal the closing balance. Importing does not post anything."
      error={w.error}
      busy={w.isPending}
      submit="Import statement"
      onSubmit={submit}
    >
      <div className={formGrid}>
        <ComboboxField
          label="Bank account"
          required
          options={banks.options}
          value={h.companyBankAccountId}
          onChange={set('companyBankAccountId')}
          hint={bank?.currencyCode ? `Statement in ${bank.currencyCode}` : undefined}
        />
        <TextField
          label="Statement number"
          required
          value={h.statementNumber}
          onChange={(e) => set('statementNumber')(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Period from"
            type="date"
            required
            value={h.periodFrom}
            onChange={(e) => set('periodFrom')(e.target.value)}
          />
          <TextField
            label="Period to"
            type="date"
            required
            value={h.periodTo}
            onChange={(e) => set('periodTo')(e.target.value)}
          />
        </div>
        <TextField
          label="Opening balance"
          required
          inputMode="decimal"
          value={h.openingBalance}
          onChange={(e) => set('openingBalance')(e.target.value)}
        />
        <TextField
          label="Closing balance"
          required
          inputMode="decimal"
          value={h.closingBalance}
          onChange={(e) => set('closingBalance')(e.target.value)}
        />
      </div>
      <details className="rounded-lg border border-border-subtle p-3 text-body-s">
        <summary className="cursor-pointer font-medium">Paste lines from a spreadsheet or CSV</summary>
        <div className="mt-3 space-y-2">
          <TextareaField
            label="Rows to paste"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            hint="Columns: date, value date, reference, description, Credit or Debit, amount. A header row is skipped."
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const r = parseStatementCsv(paste);
              setProblem(r.error);
              if (!r.error) {
                setRows(r.rows);
                setPaste('');
              }
            }}
          >
            Use these rows
          </Button>
        </div>
      </details>
      <LineGrid
        caption="Statement lines"
        cols={LINE_COLS}
        rows={rows}
        blank={BLANK}
        errors={errors}
        onChange={setRows}
      />
      <p className={`text-right text-body-s ${hasBalances && !agrees ? 'text-danger' : 'text-fg-muted'}`}>
        Opening {aed(h.openingBalance || 0)} + lines {aed(net / 100)} = {aed(computed)}
        {hasBalances
          ? agrees
            ? ' · agrees with the closing balance'
            : ` · closing balance is ${aed(h.closingBalance)}`
          : ''}
      </p>
      <Problem text={problem} />
    </FormDialog>
  );
}

/* ---------------- Reconciliation sessions ---------------- */

/** Session statuses resume accepts (BRS ResumeSessionAsync: Closed and Approved must be reopened first). */
export const canResume = (status: string) => status !== 'Closed' && status !== 'Approved';
const SESSION_STATUSES = ['Draft', 'InProgress', 'Review', 'Approved', 'Closed', 'Reopened'];

/**
 * Reconciliation sessions from the server (BE-058, GET /bank-reconciliation/sessions, paged and filtered)
 * with Resume (POST …/sessions/{id}/resume, finance.bank_rec.match), which moves a draft to In progress.
 */
export function BankRecPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const toast = useToast();
  const allowed = can(PERM.bankRec.view);
  const banks = useCompanyBanks(allowed);
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ companyBankAccountId: '', status: '', fromDate: '', toDate: '' });
  const [page, setPage] = useState(1);
  const badDates = !!(f.fromDate && f.toDate && f.toDate < f.fromDate);
  const q = useFinGet<{ items: RecSession[]; totalCount: number }>(
    `${P.bankRec}/sessions?${qs({ ...f, page, pageSize: PAGE })}`,
    allowed && !badDates,
  );
  const w = useFinWrite();
  const printCol = usePrintColumn<RecSession>(
    'BANK_RECONCILIATION',
    (s) => s.id,
    (s) => s.sessionNumber,
  );
  if (!allowed) return <Denied title="Bank reconciliation" />;
  const open = (id: string) => void navigate({ to: '/finance/bank-reconciliation/$id', params: { id } });
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  const resume = (s: RecSession) =>
    w.mutate(
      { method: 'post', path: `${P.bankRec}/sessions/${encodeURIComponent(s.id)}/resume` },
      {
        onSuccess: () => {
          toast({ title: `${s.sessionNumber} resumed` });
          open(s.id);
        },
      },
    );
  return (
    <>
      <ListPage
        title="Bank reconciliation"
        crumbs={crumbs}
        description="Agree the bank statement with the ledger: match statement lines to ledger entries, then a second person approves and closes the reconciliation."
        newLabel="New reconciliation"
        onNew={can(PERM.bankRec.match) ? () => setCreating(true) : undefined}
        filterCount={Object.values(f).filter(Boolean).length}
        onClearFilters={() => {
          setPage(1);
          setF({ companyBankAccountId: '', status: '', fromDate: '', toDate: '' });
        }}
        filters={
          <>
            <ComboboxField
              label="Bank account"
              options={[{ value: '', label: 'All accounts' }, ...banks.options]}
              value={f.companyBankAccountId}
              onChange={set('companyBankAccountId')}
            />
            <SelectField
              label="Status"
              value={f.status}
              onChange={(e) => set('status')(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                ...SESSION_STATUSES.map((s) => ({ value: s, label: s === 'InProgress' ? 'In progress' : s })),
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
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
                error={badDates ? 'The end date is before the start date.' : undefined}
              />
            </div>
          </>
        }
      >
        {w.error ? <ErrorNote error={w.error} /> : null}
        <DataTable
          caption="Bank reconciliations"
          exportName="Bank reconciliations"
          rows={badDates ? [] : q.data?.items}
          loading={q.isPending && !badDates}
          error={q.error}
          rowKey={(s) => s.id}
          onRowClick={(s) => open(s.id)}
          emptyTitle="No reconciliations found"
          emptyDescription="Start a new reconciliation for a bank account and period."
          columns={[
            {
              key: 'n',
              header: 'Number',
              cell: (s) => <RowLink to={`/finance/bank-reconciliation/${s.id}`}>{s.sessionNumber}</RowLink>,
            },
            { key: 'b', header: 'Bank account', cell: (s) => banks.name(s.companyBankAccountId) },
            {
              key: 'p',
              header: 'Period',
              cell: (s) => `${s.periodFrom} – ${s.periodTo}`,
              hideOnMobile: true,
            },
            {
              key: 'd',
              header: 'Difference',
              align: 'right',
              cell: (s) => <Money v={s.unexplainedDifference} />,
              hideOnMobile: true,
            },
            { key: 'st', header: 'Status', cell: (s) => <StatusBadge s={s.status} /> },
            {
              key: 'x',
              header: <span className="sr-only">Actions</span>,
              cell: (s) =>
                can(PERM.bankRec.match) && canResume(s.status) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    busy={w.isPending && w.variables?.path.includes(s.id)}
                    aria-label={`Resume ${s.sessionNumber}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      resume(s);
                    }}
                  >
                    Resume
                  </Button>
                ) : null,
            },
            ...printCol,
          ]}
          footer={
            q.data && q.data.totalCount > PAGE ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      {creating ? (
        <SessionForm
          onClose={() => setCreating(false)}
          onDone={(s) => {
            setCreating(false);
            open(s.id);
          }}
        />
      ) : null}
    </>
  );
}

const monthStart = () => `${today().slice(0, 8)}01`;

/** CreateBankReconciliationSessionRequest (AFD:136-142). */
function SessionForm({ onClose, onDone }: { onClose: () => void; onDone: (s: RecSession) => void }) {
  const w = useFinWrite();
  const banks = useCompanyBanks();
  const [h, setH] = useState({
    companyBankAccountId: '',
    periodFrom: monthStart(),
    periodTo: today(),
    asOfDate: today(),
    statementOpeningBalance: '',
    statementClosingBalance: '',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const submit = () => {
    const isNum = (v: string) => v.trim() !== '' && Number.isFinite(Number(v));
    const p = !h.companyBankAccountId
      ? 'Choose the bank account.'
      : h.periodTo < h.periodFrom
        ? 'The period ends before it starts.'
        : !isNum(h.statementOpeningBalance) || !isNum(h.statementClosingBalance)
          ? 'Enter the opening and closing balances from the bank statement.'
          : undefined;
    setProblem(p);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: `${P.bankRec}/sessions`,
        body: {
          companyBankAccountId: h.companyBankAccountId,
          periodFrom: h.periodFrom,
          periodTo: h.periodTo,
          asOfDate: h.asOfDate,
          statementOpeningBalance: Number(h.statementOpeningBalance),
          statementClosingBalance: Number(h.statementClosingBalance),
        },
      },
      { onSuccess: (r) => r && onDone(r as RecSession) },
    );
  };
  return (
    <FormDialog
      open
      size="lg"
      onClose={onClose}
      title="New bank reconciliation"
      description="Use the balances printed on the bank statement for the period."
      error={w.error}
      busy={w.isPending}
      submit="Start reconciliation"
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <ComboboxField
          label="Bank account"
          required
          options={banks.options}
          value={h.companyBankAccountId}
          onChange={set('companyBankAccountId')}
        />
        <TextField
          label="Reconcile as at"
          type="date"
          required
          value={h.asOfDate}
          onChange={(e) => set('asOfDate')(e.target.value)}
        />
        <TextField
          label="Period from"
          type="date"
          required
          value={h.periodFrom}
          onChange={(e) => set('periodFrom')(e.target.value)}
        />
        <TextField
          label="Period to"
          type="date"
          required
          value={h.periodTo}
          onChange={(e) => set('periodTo')(e.target.value)}
        />
        <TextField
          label="Statement opening balance"
          required
          inputMode="decimal"
          value={h.statementOpeningBalance}
          onChange={(e) => set('statementOpeningBalance')(e.target.value)}
        />
        <TextField
          label="Statement closing balance"
          required
          inputMode="decimal"
          value={h.statementClosingBalance}
          onChange={(e) => set('statementClosingBalance')(e.target.value)}
        />
      </div>
      <Problem text={problem} />
    </FormDialog>
  );
}

interface MatchTarget {
  line: StatementLine;
  journalLineId?: string;
  amount?: number;
}

export function BankRecSessionPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const isMe = useIsMe();
  const toast = useToast();
  const allowed = can(PERM.bankRec.view);
  const q = useFinGet<RecDetail>(`${P.bankRec}/sessions/${encodeURIComponent(String(id ?? ''))}`, allowed);
  const banks = useCompanyBanks(allowed);
  const w = useFinWrite();
  const sw = useFinWrite();
  const [act, setAct] = useState<ConfirmSpec>();
  const [match, setMatch] = useState<MatchTarget>();
  const [tolerance, setTolerance] = useState('5');
  if (!allowed) return <Denied title="Bank reconciliation" />;
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(det) => {
          const s = det.session;
          const st = s.status;
          const open = REC_OPEN.includes(st);
          const mine = isMe(s.createdByUserId);
          const path = (a: string) => `${P.bankRec}/sessions/${encodeURIComponent(s.id)}/${a}`;
          const body = (reason: string) => ({ concurrencyStamp: s.concurrencyStamp, reason: reason || null });
          const canMatch = open && can(PERM.bankRec.match);
          const canApprove = open && can(PERM.bankRec.close);
          const canClose = st === 'Approved' && can(PERM.bankRec.close);
          const canReopen = st === 'Closed' && can(PERM.bankRec.reopen);
          const lineOf = (lid: string) => det.unmatchedStatementLines.find((l) => l.id === lid);
          const diff = Number(s.unexplainedDifference);
          const pending = det.suggestions.filter((x) => x.status === 'Pending');
          return (
            <>
              <PageHeader
                title={`Reconciliation ${s.sessionNumber}`}
                crumbs={[...crumbs, { label: 'Bank reconciliation', to: '/finance/bank-reconciliation' }]}
                meta={<StatusBadge s={st} />}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <PrintExportActions
                      documents={[{ code: 'BANK_RECONCILIATION', label: 'Bank reconciliation' }]}
                      sourceResourceId={s.id}
                      sourceLabel={s.sessionNumber}
                    />
                    {canApprove && !mine ? (
                      <Button
                        icon={decisionIcon('approve')}
                        onClick={() =>
                          setAct({
                            title: `Approve ${s.sessionNumber}`,
                            description:
                              'After approval no more matches can be made; the reconciliation can then be closed.',
                            confirm: 'Approve',
                            path: path('approve'),
                            body,
                            done: 'Reconciliation approved',
                            reason: 'optional',
                            warning:
                              cents(diff) !== 0
                                ? `There is still an unexplained difference of ${aed(diff)}. Approve only if it is understood.`
                                : undefined,
                          })
                        }
                      >
                        Approve
                      </Button>
                    ) : null}
                    {canClose ? (
                      <Button
                        onClick={() =>
                          setAct({
                            title: `Close ${s.sessionNumber}`,
                            description:
                              'Closing keeps a snapshot of this reconciliation. It can be reopened with a reason.',
                            confirm: 'Close reconciliation',
                            path: path('close'),
                            body,
                            done: 'Reconciliation closed',
                            reason: 'optional',
                          })
                        }
                      >
                        Close
                      </Button>
                    ) : null}
                    {canReopen ? (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setAct({
                            title: `Reopen ${s.sessionNumber}`,
                            description:
                              'Reopening allows matches to change again; it must then be approved again.',
                            confirm: 'Reopen',
                            path: path('reopen'),
                            body,
                            done: 'Reconciliation reopened',
                            reason: 'required',
                          })
                        }
                      >
                        Reopen
                      </Button>
                    ) : null}
                  </div>
                }
              />
              {canApprove && mine ? (
                <SodNote text="You started this reconciliation, so another person must approve it (segregation of duties)." />
              ) : null}
              <Card className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-title-s font-semibold">{banks.name(s.companyBankAccountId)}</h2>
                  <Badge tone={cents(diff) === 0 ? 'success' : 'danger'}>
                    {cents(diff) === 0 ? 'No unexplained difference' : `Unexplained difference ${aed(diff)}`}
                  </Badge>
                </div>
                <DescriptionList
                  columns={3}
                  items={[
                    { label: 'Period', value: `${s.periodFrom} – ${s.periodTo}` },
                    { label: 'As at', value: s.asOfDate },
                    { label: 'Matched', value: <Money v={s.matchedAmount} /> },
                    { label: 'Statement opening', value: <Money v={s.statementOpeningBalance} /> },
                    { label: 'Statement closing', value: <Money v={s.statementClosingBalance} /> },
                    { label: 'Deposits not yet on statement', value: <Money v={s.outstandingDeposits} /> },
                    { label: 'Ledger opening', value: <Money v={s.ledgerOpeningBalance} /> },
                    { label: 'Ledger closing', value: <Money v={s.ledgerClosingBalance} /> },
                    { label: 'Cheques not yet presented', value: <Money v={s.outstandingCheques} /> },
                    ...(s.reopenReason ? [{ label: 'Reopened because', value: s.reopenReason }] : []),
                    { label: 'Started', value: dt(s.createdAtUtc) },
                  ]}
                />
              </Card>

              <Section
                title={`Suggested matches (${pending.length})`}
                action={
                  open ? (
                    <div className="flex items-end gap-2">
                      <TextField
                        label="Date tolerance (days)"
                        inputMode="numeric"
                        className="w-40"
                        value={tolerance}
                        onChange={(e) => setTolerance(e.target.value)}
                      />
                      <Button
                        variant="secondary"
                        busy={sw.isPending}
                        disabled={pending.length > 0}
                        title={pending.length > 0 ? 'Work through the current suggestions first' : undefined}
                        onClick={() =>
                          sw.mutate(
                            {
                              method: 'post',
                              path: `${path('suggestions')}?${qs({ dateToleranceDays: Math.max(0, Math.round(Number(tolerance) || 0)) })}`,
                            },
                            {
                              onSuccess: (r) =>
                                toast({
                                  title:
                                    Array.isArray(r) && r.length
                                      ? `${r.length} suggestion(s) found`
                                      : 'No new suggestions',
                                }),
                            },
                          )
                        }
                      >
                        Find suggestions
                      </Button>
                    </div>
                  ) : null
                }
              >
                {sw.error ? <StatusMessage kind="error" title="Could not find suggestions" /> : null}
                <Card>
                  <DataTable
                    caption="Suggested matches"
                    rows={pending}
                    rowKey={(x) => x.id}
                    emptyTitle="No suggestions"
                    emptyDescription="Suggestions pair statement lines with ledger entries of the same amount and a close date."
                    columns={[
                      {
                        key: 'd',
                        header: 'Statement date',
                        cell: (x) => d(lineOf(x.bankStatementLineId)?.transactionDate),
                      },
                      {
                        key: 'r',
                        header: 'Reference',
                        cell: (x) => d(lineOf(x.bankStatementLineId)?.bankReference),
                      },
                      { key: 'w', header: 'Why', cell: (x) => d(x.matchReason), hideOnMobile: true },
                      {
                        key: 'c',
                        header: 'Confidence',
                        cell: (x) => (
                          <Badge tone={Number(x.confidenceScore) >= 90 ? 'success' : 'info'}>
                            {Number(x.confidenceScore) >= 90 ? 'High' : 'Medium'}
                          </Badge>
                        ),
                      },
                      {
                        key: 'a',
                        header: 'Amount',
                        align: 'right',
                        cell: (x) => <Money v={x.suggestedAmount} />,
                      },
                      {
                        key: 'x',
                        header: <span className="sr-only">Action</span>,
                        cell: (x) => {
                          const line = lineOf(x.bankStatementLineId);
                          return canMatch && line ? (
                            <Button
                              size="sm"
                              aria-label={`Match ${line.bankReference ?? line.transactionDate} ${aed(x.suggestedAmount)}`}
                              onClick={() =>
                                setMatch({ line, journalLineId: x.journalLineId, amount: x.suggestedAmount })
                              }
                            >
                              Match
                            </Button>
                          ) : null;
                        },
                      },
                    ]}
                  />
                </Card>
              </Section>

              <Section title={`Statement lines not yet matched (${det.unmatchedStatementLines.length})`}>
                <Card>
                  <DataTable
                    caption="Statement lines not yet matched"
                    rows={det.unmatchedStatementLines}
                    rowKey={(l) => l.id}
                    emptyTitle="Every statement line is matched"
                    columns={[
                      { key: 'd', header: 'Date', cell: (l) => l.transactionDate },
                      { key: 'r', header: 'Reference', cell: (l) => d(l.bankReference) },
                      { key: 'ds', header: 'Description', cell: (l) => d(l.description), hideOnMobile: true },
                      { key: 'in', header: 'Money in', align: 'right', cell: (l) => inOut(l, 'Credit') },
                      { key: 'out', header: 'Money out', align: 'right', cell: (l) => inOut(l, 'Debit') },
                      {
                        key: 'rem',
                        header: 'Not matched',
                        align: 'right',
                        cell: (l) => <Money v={l.remainingAmount} />,
                      },
                      {
                        key: 'x',
                        header: <span className="sr-only">Action</span>,
                        cell: (l) =>
                          canMatch ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              aria-label={`Match ${l.bankReference ?? l.transactionDate} manually`}
                              onClick={() => setMatch({ line: l })}
                            >
                              Match manually
                            </Button>
                          ) : null,
                      },
                    ]}
                  />
                </Card>
              </Section>

              <Section title={`Matched (${det.activeMatches.length})`}>
                <Card>
                  <DataTable
                    caption="Matched statement lines"
                    rows={det.activeMatches}
                    rowKey={(m) => m.id}
                    emptyTitle="Nothing matched yet"
                    columns={[
                      { key: 'd', header: 'Effective date', cell: (m) => m.effectiveDate },
                      {
                        key: 't',
                        header: 'Type',
                        cell: (m) => (m.matchType === 'BankAdjustment' ? 'Bank adjustment' : 'Match'),
                      },
                      { key: 'e', header: 'Evidence', cell: (m) => d(m.evidenceRef), hideOnMobile: true },
                      { key: 'r', header: 'Note', cell: (m) => d(m.reason), hideOnMobile: true },
                      {
                        key: 'a',
                        header: 'Amount',
                        align: 'right',
                        cell: (m) => <Money v={m.matchedAmount} />,
                      },
                      {
                        key: 'x',
                        header: <span className="sr-only">Action</span>,
                        cell: (m) =>
                          open && can(PERM.bankRec.reverse) && m.matchType !== 'BankAdjustment' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Undo match of ${aed(m.matchedAmount)} on ${m.effectiveDate}`}
                              onClick={() =>
                                setAct({
                                  title: 'Undo this match',
                                  description: 'The statement line becomes unmatched again.',
                                  confirm: 'Undo match',
                                  path: path(`matches/${encodeURIComponent(m.id)}/reverse`),
                                  body: (reason) => ({ reason }),
                                  done: 'Match undone',
                                  danger: true,
                                  reason: 'required',
                                })
                              }
                            >
                              Undo
                            </Button>
                          ) : null,
                      },
                    ]}
                  />
                </Card>
              </Section>
              <p className="text-body-s text-fg-muted">
                Bank charges and interest that are not in the ledger yet need a bank adjustment, which posts a
                journal. That needs accountant sign-off (FIN-001) and is not available in this application
                yet.
              </p>
              <ConfirmDialog spec={act} onClose={() => setAct(undefined)} write={w} />
              {match ? (
                <MatchForm
                  session={s}
                  glAccountId={banks.get(s.companyBankAccountId)?.glAccountId ?? undefined}
                  target={match}
                  onClose={() => setMatch(undefined)}
                />
              ) : null}
            </>
          );
        }}
      </Loadable>
    </div>
  );
}

/** ConfirmBankMatchRequest (AFD:144-150). Without a suggestion, the ledger line is chosen from the journal register. */
function MatchForm({
  session,
  glAccountId,
  target,
  onClose,
}: {
  session: RecSession;
  glAccountId?: string;
  target: MatchTarget;
  onClose: () => void;
}) {
  const w = useFinWrite();
  const toast = useToast();
  const can = useFinCan();
  const l = target.line;
  const manual = !target.journalLineId;
  const [h, setH] = useState({
    journalId: '',
    journalLineId: target.journalLineId ?? '',
    amount: String(target.amount ?? l.remainingAmount),
    effectiveDate: l.transactionDate,
    evidenceRef: '',
    reason: '',
  });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const canJournals = can(PERM.journals);
  const register = useFinGet<{ items: Journal[] }>(
    `${FIN}/journals/register?${qs({ glAccountId, fromDate: session.periodFrom, toDate: session.periodTo, page: 1, pageSize: 200 })}`,
    manual && canJournals,
  );
  const journal = useFinGet<{ journal: Journal; lines: JournalLine[] }>(
    `${FIN}/journals/${encodeURIComponent(h.journalId)}`,
    manual && canJournals && !!h.journalId,
  );
  const lineOpts = useMemo(
    () =>
      (journal.data?.lines ?? [])
        .filter((x) => !glAccountId || x.glAccountId === glAccountId)
        .map((x) => ({
          value: x.id,
          label: `Line ${x.lineNumber} · ${Number(x.debitAed) ? `Debit ${aed(x.debitAed)}` : `Credit ${aed(x.creditAed)}`}${x.description ? ` · ${x.description}` : ''}`,
        })),
    [journal.data, glAccountId],
  );
  const submit = () => {
    const amt = Number(h.amount);
    const p = !h.journalLineId
      ? 'Choose the ledger line.'
      : !(amt > 0)
        ? 'Enter an amount greater than zero.'
        : cents(amt) > cents(l.remainingAmount)
          ? `The statement line has only ${aed(l.remainingAmount)} left to match.`
          : undefined;
    setProblem(p);
    if (p) return;
    w.mutate(
      {
        method: 'post',
        path: `${P.bankRec}/sessions/${encodeURIComponent(session.id)}/matches`,
        body: {
          bankStatementLineId: l.id,
          journalLineId: h.journalLineId,
          amountToMatch: amt,
          effectiveDate: h.effectiveDate,
          evidenceRef: nul(h.evidenceRef),
          reason: nul(h.reason),
        },
      },
      {
        onSuccess: () => {
          toast({ title: 'Matched' });
          onClose();
        },
      },
    );
  };
  return (
    <FormDialog
      open
      size="lg"
      onClose={onClose}
      title={manual ? 'Match a statement line' : 'Confirm suggested match'}
      description={`${l.transactionDate} · ${l.bankReference ?? 'no reference'} · ${l.direction === 'Credit' ? 'money in' : 'money out'} ${aed(l.amount)}. Matching records the link only; nothing is posted.`}
      error={w.error}
      busy={w.isPending}
      submit="Match"
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {manual ? (
          <>
            <ComboboxField
              label="Ledger entry"
              required
              options={(register.data?.items ?? []).map((j) => ({
                value: j.id,
                label: `${j.journalNumber} · ${j.accountingDate}`,
                hint: `${j.description ?? ''} ${aed(j.totalDebitAed)}`.trim(),
              }))}
              value={h.journalId}
              onChange={(v) => setH((o) => ({ ...o, journalId: v, journalLineId: '' }))}
              hint={
                canJournals
                  ? 'Posted entries on this bank account in the period.'
                  : 'List unavailable for your account.'
              }
            />
            <ComboboxField
              label="Ledger line"
              required
              options={lineOpts}
              value={h.journalLineId}
              onChange={set('journalLineId')}
              hint={h.journalId ? undefined : 'Choose the entry first.'}
            />
          </>
        ) : null}
        <TextField
          label="Amount to match"
          required
          inputMode="decimal"
          value={h.amount}
          onChange={(e) => set('amount')(e.target.value)}
        />
        <TextField
          label="Effective date"
          type="date"
          required
          value={h.effectiveDate}
          onChange={(e) => set('effectiveDate')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={h.evidenceRef}
          onChange={(e) => set('evidenceRef')(e.target.value)}
        />
        <TextField label="Note" value={h.reason} onChange={(e) => set('reason')(e.target.value)} />
      </div>
      <Problem text={problem} />
    </FormDialog>
  );
}
