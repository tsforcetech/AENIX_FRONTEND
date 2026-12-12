import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import type { Row } from '@/features/ops-shared/ops-ui';
import {
  CUSTOMER,
  comTone,
  span,
  useComCan,
  useComGet,
  withQuery,
  words,
  type Paged,
} from './commercial-api';
import { CONTRACTS, CONTRACT_STATUSES, type Contract } from './contract-api';
import { ContractHeaderDialog, type ContractDialogMode } from './ContractHeaderDialog';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE = 25;

export const StatusBadge = ({ s }: { s: unknown }) =>
  s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null;

const period = (c: Contract) => span(c.effectiveFrom, c.effectiveTo);

/** OP004.01 — GET /contracts (customer, status) and GET /contracts/renewals-due; create direct or from a quotation. */
export function ContractsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const [view, setView] = useState('all');
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [days, setDays] = useState('30');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<ContractDialogMode>();
  const allowed = can('contract.view');
  const list = useComGet<Paged<Contract>>(
    withQuery(CONTRACTS, { customerId, status, page: String(page), pageSize: String(PAGE) }),
    allowed && view === 'all',
  );
  const due = useComGet<Contract[]>(
    withQuery(`${CONTRACTS}/renewals-due`, { daysAhead: String(Number(days) || 30) }),
    allowed && view === 'due',
  );
  const printAction = usePrintRowAction<Contract>(
    'CONTRACT',
    (r) => r.id,
    (r) => r.contractNumber,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Customer contracts" />
        <StatusMessage kind="denied" title="You do not have permission to view contracts" />
      </div>
    );
  const open = (r: Row | undefined) => {
    if (r?.id) void navigate({ to: '/crm/contracts/$id', params: { id: String(r.id) } });
  };
  const create = can('contract.manage');
  const fromQuote = create && can('quotation.view');
  const rows = view === 'due' ? (due.data ?? []) : (list.data?.items ?? []);
  const q = view === 'due' ? due : list;
  const viewValue = view === 'due' ? 'due' : status;
  const setViewValue = (v: string) => {
    setPage(1);
    if (v === 'due') setView('due');
    else {
      setView('all');
      setStatus(v);
    }
  };
  return (
    <>
      <ListPage
        title="Customer contracts"
        description="Agreed prices and terms for a period. Active contracts supply rates to quotations and orders."
        views={[
          ...statusViews('Customer contracts', CONTRACT_STATUSES, (s) => words(s)),
          { value: 'due', label: 'Contracts due for renewal' },
        ]}
        view={viewValue}
        onView={setViewValue}
        newLabel="New contract"
        onNew={create ? () => setDialog({ kind: 'new' }) : undefined}
        moreItems={
          fromQuote
            ? [{ label: 'New contract from a quotation', onSelect: () => setDialog({ kind: 'quote' }) }]
            : []
        }
        exportName={view === 'due' ? 'Contract renewals due' : 'Contracts'}
        filterCount={view === 'due' ? (days !== '30' ? 1 : 0) : customerId ? 1 : 0}
        onClearFilters={() => {
          setCustomerId('');
          setDays('30');
          setPage(1);
        }}
        filters={
          view === 'all' ? (
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={customerId}
              onChange={(v) => {
                setPage(1);
                setCustomerId(v);
              }}
              allLabel="All customers"
            />
          ) : (
            <TextField
              label="Ending within (days)"
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              hint="Active contracts that end within this many days."
            />
          )
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption={view === 'due' ? 'Renewals due' : 'Contracts'}
          rows={rows}
          loading={q.isPending}
          rowKey={(r) => r.id}
          onRowClick={(r) => open(r)}
          emptyTitle={view === 'due' ? 'No contracts end in that period' : 'No contracts'}
          emptyDescription={
            view === 'due'
              ? 'Try a longer period.'
              : 'A contract fixes a customer’s prices and terms for a period.'
          }
          columns={[
            {
              key: 'd',
              header: 'Period',
              hideOnMobile: true,
              cell: (r) => <span className="whitespace-nowrap">{period(r)}</span>,
            },
            {
              key: 'n',
              header: 'Contract',
              cell: (r) => (
                <div>
                  <Link to="/crm/contracts/$id" params={{ id: r.id }} className={numberLinkClass}>
                    {r.contractNumber}
                  </Link>
                  <span className="block text-caption text-fg-muted">{r.contractName}</span>
                  <MobileMeta>
                    {r.customerName ?? r.customerCode ?? '—'} · {period(r)}
                  </MobileMeta>
                </div>
              ),
            },
            {
              key: 'r',
              header: 'Reference',
              hideOnMobile: true,
              cell: (r) => (r.sourceQuotationNumber ? `Quotation ${r.sourceQuotationNumber}` : '—'),
            },
            {
              key: 'c',
              header: 'Customer',
              hideOnMobile: true,
              cell: (r) => r.customerName ?? r.customerCode ?? '—',
            },
            { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
            {
              key: 'l',
              header: 'Services',
              hideOnMobile: true,
              align: 'right',
              cell: (r) => String(r.lines?.length ?? 0),
            },
            {
              key: 'v',
              header: 'Version',
              hideOnMobile: true,
              align: 'right',
              cell: (r) => String(r.currentVersionNumber),
            },
            actionsColumn<Contract>(
              (r) => r.contractNumber,
              (r) => [
                { kind: 'open', to: '/crm/contracts/$id', params: { id: r.id } },
                // Same rule as the detail page's Edit button (draft contract + commercial.contract.manage).
                r.status === 'Draft' &&
                  create && {
                    kind: 'edit',
                    to: '/crm/contracts/$id',
                    params: { id: r.id },
                    search: EDIT_SEARCH,
                  },
                printAction(r),
              ],
            ),
          ]}
          footer={
            view === 'all' && list.data ? (
              <Pagination page={page} pageSize={PAGE} total={list.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
      {dialog ? (
        <ContractHeaderDialog mode={dialog} onClose={() => setDialog(undefined)} onDone={open} />
      ) : null}
    </>
  );
}
