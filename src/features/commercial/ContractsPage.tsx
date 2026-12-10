import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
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
import { emptyText } from './commercial-ui';
import { CONTRACTS, CONTRACT_STATUSES, type Contract } from './contract-api';
import { ContractHeaderDialog, type ContractDialogMode } from './ContractHeaderDialog';
import { usePrintColumn } from '@/features/documents/PrintButton';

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
  const printCol = usePrintColumn<Contract>(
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
  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer contracts"
        description="Agreed prices and terms for a period. Active contracts supply rates to quotations and orders."
        actions={
          create ? (
            <div className="flex flex-wrap gap-2">
              {fromQuote ? (
                <Button variant="secondary" onClick={() => setDialog({ kind: 'quote' })}>
                  From quotation
                </Button>
              ) : null}
              <Button icon={<Plus aria-hidden="true" />} onClick={() => setDialog({ kind: 'new' })}>
                New contract
              </Button>
            </div>
          ) : null
        }
      />
      <Tabs
        label="Contract views"
        value={view}
        onChange={(v) => {
          setView(v);
          setPage(1);
        }}
        items={[
          { value: 'all', label: 'All contracts' },
          { value: 'due', label: 'Renewals due' },
        ]}
      />
      <Card>
        <CardBody>
          {view === 'all' ? (
            <div className="grid gap-4 sm:grid-cols-2">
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
              <PickField
                label="Status"
                options={[
                  { value: '', label: 'All' },
                  ...CONTRACT_STATUSES.map((s) => ({ value: s, label: words(s) })),
                ]}
                value={status}
                onChange={(v) => {
                  setPage(1);
                  setStatus(v);
                }}
              />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Ending within (days)"
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                hint="Active contracts that end within this many days."
              />
            </div>
          )}
        </CardBody>
      </Card>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption={view === 'due' ? 'Renewals due' : 'Contracts'}
        exportName={view === 'due' ? 'Contract renewals due' : 'Contracts'}
        rows={rows}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle={view === 'due' ? 'No contracts end in that period' : 'No contracts'}
        emptyDescription={
          view === 'due'
            ? 'Try a longer period.'
            : emptyText({
                filtered: !!(customerId || status),
                onClear: () => {
                  setCustomerId('');
                  setStatus('');
                  setPage(1);
                },
                hint: 'A contract fixes a customer’s prices and terms for a period.',
                cta: create ? (
                  <Button size="sm" onClick={() => setDialog({ kind: 'new' })}>
                    New contract
                  </Button>
                ) : undefined,
              })
        }
        columns={[
          {
            key: 'n',
            header: 'Contract',
            cell: (r) => (
              <div>
                <Link
                  to="/crm/contracts/$id"
                  params={{ id: r.id }}
                  className="font-medium text-link"
                  aria-label={`Open ${r.contractNumber}`}
                >
                  {r.contractNumber}
                </Link>
                <span className="block text-caption text-fg-muted">{r.contractName}</span>
              </div>
            ),
          },
          { key: 'c', header: 'Customer', cell: (r) => r.customerName ?? r.customerCode ?? '—' },
          { key: 'p', header: 'Period', cell: period },
          { key: 'l', header: 'Services', hideOnMobile: true, cell: (r) => String(r.lines?.length ?? 0) },
          { key: 'v', header: 'Version', hideOnMobile: true, cell: (r) => String(r.currentVersionNumber) },
          { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
          ...printCol,
        ]}
        footer={
          view === 'all' && list.data ? (
            <Pagination page={page} pageSize={PAGE} total={list.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      {dialog ? (
        <ContractHeaderDialog mode={dialog} onClose={() => setDialog(undefined)} onDone={open} />
      ) : null}
    </div>
  );
}
