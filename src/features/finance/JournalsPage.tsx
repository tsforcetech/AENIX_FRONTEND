import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { SelectField, TextField } from '@/shared/ui/Field';
import { ListPage, MobileMeta, numberLinkClass } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { formatDate } from '@/shared/utils/format';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import type { LookupSpec } from '@/features/master-data/registry';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { Loadable, Section, d, dt } from '@/features/ops-shared/ops-ui';
import {
  FIN,
  aed,
  finPath,
  useFinCan,
  useFinGet,
  words,
  type FinancialYear,
  type GlAccount,
  type Journal,
  type JournalLine,
} from './finance-api';
import { PrintExportActions, usePrintColumn } from '@/features/documents/PrintButton';

const PAGE = 50;
const GL: LookupSpec = { resource: 'chart-of-accounts', value: 'id' };
const COST_CENTRE: LookupSpec = { resource: 'cost-centres', value: 'id' };
const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };

interface Register {
  items: Journal[];
  totalCount: number;
  page: number;
  pageSize: number;
}

const qs = (q: Record<string, string>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v.trim()) p.set(k, v.trim());
  return p.toString();
};

/** Journal register — GET /accounts/journals/register (GLE:436-444; GLRS:16-67). Read only. */
export function JournalsPage() {
  const can = useFinCan();
  const navigate = useNavigate();
  const allowed = can('finance.journal.view');
  const [f, setF] = useState({
    financialYearId: '',
    fromDate: '',
    toDate: '',
    glAccountId: '',
    costCentreId: '',
    sourceEventType: '',
    currencyCode: '',
  });
  const [page, setPage] = useState(1);
  const set = (k: keyof typeof f) => (v: string) => {
    setPage(1);
    setF((o) => ({ ...o, [k]: v }));
  };
  const years = useFinGet<FinancialYear[]>(`${FIN}/financial-years`, allowed && can('finance.invoice.view'));
  const q = useFinGet<Register>(
    `${FIN}/journals/register?${qs({ ...f, page: String(page), pageSize: String(PAGE) })}`,
    allowed,
  );
  const printCol = usePrintColumn<Journal>(
    'JOURNAL_VOUCHER',
    (j) => j.id,
    (j) => j.journalNumber,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Journal register" />
        <StatusMessage kind="denied" title="You do not have permission to view journals" />
      </div>
    );
  const badDates = f.fromDate && f.toDate && f.toDate < f.fromDate;
  return (
    <ListPage
      title="Journal register"
      crumbs={[{ label: 'Finance workbench', to: '/finance' }]}
      description="Posted journals, newest accounting date first. Journals are created by posting documents; they are never edited here."
      filterCount={Object.values(f).filter(Boolean).length}
      onClearFilters={() => {
        setPage(1);
        setF({
          financialYearId: '',
          fromDate: '',
          toDate: '',
          glAccountId: '',
          costCentreId: '',
          sourceEventType: '',
          currencyCode: '',
        });
      }}
      filters={
        <>
          {can('finance.invoice.view') ? (
            <SelectField
              label="Financial year"
              value={f.financialYearId}
              onChange={(e) => set('financialYearId')(e.target.value)}
              options={[
                { value: '', label: 'All years' },
                ...(years.data ?? []).map((y) => ({ value: y.id, label: `${y.yearCode} · ${y.name}` })),
              ]}
            />
          ) : null}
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
          <TextField
            label="Source event"
            hint="For example PurchaseInvoice"
            value={f.sourceEventType}
            onChange={(e) => set('sourceEventType')(e.target.value)}
          />
          {can('finance.invoice.view') ? (
            <LookupPick
              label="Account"
              spec={GL}
              value={f.glAccountId}
              onChange={set('glAccountId')}
              allLabel="All accounts"
            />
          ) : null}
          {can('finance.invoice.view') ? (
            <LookupPick
              label="Cost centre"
              spec={COST_CENTRE}
              value={f.costCentreId}
              onChange={set('costCentreId')}
              allLabel="All cost centres"
            />
          ) : null}
          <LookupPick
            label="Currency"
            spec={CURRENCY}
            value={f.currencyCode}
            onChange={set('currencyCode')}
            allLabel="All currencies"
          />
        </>
      }
    >
      {badDates ? (
        <StatusMessage
          kind="error"
          title="Check the dates"
          description="The end date is before the start date."
        />
      ) : null}
      <DataTable
        caption="Journals"
        exportName="Journals"
        rows={badDates ? [] : q.data?.items}
        loading={q.isPending}
        error={q.error}
        rowKey={(j) => j.id}
        onRowClick={(j) => void navigate({ to: '/finance/journals/$id', params: { id: j.id } })}
        emptyTitle="No journals found"
        emptyDescription="Nothing has been posted for these filters."
        columns={[
          {
            key: 'date',
            header: 'Date',
            hideOnMobile: true,
            cell: (j) => <span className="whitespace-nowrap">{formatDate(j.accountingDate)}</span>,
          },
          {
            key: 'no',
            header: 'Journal',
            cell: (j) => (
              <div>
                <Link
                  to="/finance/journals/$id"
                  params={{ id: j.id }}
                  className={numberLinkClass}
                  aria-label={`Open ${j.journalNumber}`}
                >
                  {j.journalNumber}
                </Link>
                <MobileMeta>{formatDate(j.accountingDate)}</MobileMeta>
              </div>
            ),
          },
          { key: 'src', header: 'Reference', hideOnMobile: true, cell: (j) => words(j.sourceEventType) },
          { key: 'desc', header: 'Description', cell: (j) => d(j.description), hideOnMobile: true },
          { key: 'dr', header: 'Debit (AED)', align: 'right', cell: (j) => aed(j.totalDebitAed) },
          {
            key: 'cr',
            header: 'Credit (AED)',
            align: 'right',
            hideOnMobile: true,
            cell: (j) => aed(j.totalCreditAed),
          },
          {
            key: 'rev',
            header: <span className="sr-only">Reversal</span>,
            cell: (j) =>
              j.reversedByJournalId ? (
                <Badge tone="warning">Reversed</Badge>
              ) : j.reversalOfJournalId ? (
                <Badge tone="info">Reversal</Badge>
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
  );
}

/** One journal and its lines — GET /accounts/journals/{id} (FE:455-463). */
export function JournalPage() {
  const { id } = useParams({ strict: false });
  const can = useFinCan();
  const allowed = can('finance.journal.view');
  const q = useFinGet<{ journal: Journal; lines: JournalLine[] }>(
    finPath('journals', String(id ?? '')),
    allowed,
  );
  const accounts = useFinGet<GlAccount[]>(`${FIN}/chart-of-accounts`, allowed && can('finance.invoice.view'));
  const centres = useFinGet<{ id: string; code: string; name: string }[]>(
    `${FIN}/cost-centres`,
    allowed && can('finance.invoice.view'),
  );
  const crumbs = [
    { label: 'Finance workbench', to: '/finance' },
    { label: 'Journal register', to: '/finance/journals' },
  ];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Journal" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view journals" />
      </div>
    );
  const acc = (gid: string) => {
    const a = accounts.data?.find((x) => x.id === gid);
    return a ? `${a.accountCode} · ${a.name}` : gid;
  };
  const cc = (cid?: string | null) => {
    if (!cid) return '—';
    const c = centres.data?.find((x) => x.id === cid);
    return c ? `${c.code} · ${c.name}` : cid;
  };
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {({ journal: j, lines }) => (
          <>
            <PageHeader
              title={`Journal ${j.journalNumber}`}
              crumbs={crumbs}
              description={j.description ?? undefined}
              meta={
                j.reversedByJournalId ? (
                  <Badge tone="warning">Reversed</Badge>
                ) : j.reversalOfJournalId ? (
                  <Badge tone="info">Reversal</Badge>
                ) : (
                  <Badge tone="success">Posted</Badge>
                )
              }
              actions={
                <PrintExportActions
                  documents={[{ code: 'JOURNAL_VOUCHER', label: 'Journal voucher' }]}
                  sourceResourceId={j.id}
                  sourceLabel={j.journalNumber}
                />
              }
            />
            <Card className="p-5">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Accounting date', value: j.accountingDate },
                  { label: 'Source', value: words(j.sourceEventType) },
                  { label: 'Posted', value: dt(j.postedAtUtc) },
                  { label: 'Currency', value: `${d(j.sourceCurrencyCode)} → ${d(j.functionalCurrencyCode)}` },
                  { label: 'Total debit (AED)', value: aed(j.totalDebitAed) },
                  { label: 'Total credit (AED)', value: aed(j.totalCreditAed) },
                  { label: 'Approval reference', value: d(j.approvalReference) },
                ]}
              />
            </Card>
            <Section title={`Lines (${lines.length})`}>
              <DataTable
                caption="Journal lines"
                rows={lines}
                rowKey={(l) => l.id}
                columns={[
                  { key: 'n', header: '#', cell: (l) => l.lineNumber },
                  { key: 'acc', header: 'Account', cell: (l) => acc(l.glAccountId) },
                  { key: 'role', header: 'Role', cell: (l) => words(l.accountRole), hideOnMobile: true },
                  { key: 'cc', header: 'Cost centre', cell: (l) => cc(l.costCentreId), hideOnMobile: true },
                  {
                    key: 'fx',
                    header: 'Original amount',
                    hideOnMobile: true,
                    align: 'right',
                    cell: (l) =>
                      l.originalCurrencyAmount == null
                        ? '—'
                        : `${d(l.transactionCurrencyCode)} ${aed(l.originalCurrencyAmount)}${l.fxRate ? ` @ ${l.fxRate}` : ''}`,
                  },
                  {
                    key: 'dr',
                    header: 'Debit (AED)',
                    align: 'right',
                    cell: (l) => (l.debitAed ? aed(l.debitAed) : ''),
                  },
                  {
                    key: 'cr',
                    header: 'Credit (AED)',
                    align: 'right',
                    cell: (l) => (l.creditAed ? aed(l.creditAed) : ''),
                  },
                ]}
              />
            </Section>
          </>
        )}
      </Loadable>
    </div>
  );
}
