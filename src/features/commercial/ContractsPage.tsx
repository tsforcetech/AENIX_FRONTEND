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
import { ActionDialog, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  CUSTOMER,
  addDays,
  comTone,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';
import { CONTRACTS, CONTRACT_STATUSES, type Contract } from './contract-api';

const PAGE = 25;

export const StatusBadge = ({ s }: { s: unknown }) =>
  s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null;

const period = (c: Contract) => `${c.effectiveFrom} → ${c.effectiveTo}`;

/** OP004.01 — GET /contracts (customer, status) and GET /contracts/renewals-due; create direct or from a quotation. */
export function ContractsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const [view, setView] = useState('all');
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [days, setDays] = useState('30');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const allowed = can('contract.view');
  const list = useComGet<Paged<Contract>>(
    withQuery(CONTRACTS, { customerId, status, page: String(page), pageSize: String(PAGE) }),
    allowed && view === 'all',
  );
  const due = useComGet<Contract[]>(
    withQuery(`${CONTRACTS}/renewals-due`, { daysAhead: String(Number(days) || 30) }),
    allowed && view === 'due',
  );
  const approved = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { status: 'Approved', page: '1', pageSize: '100' }),
    !!action && action.path.endsWith('from-quotation'),
  );
  const accepted = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { status: 'Accepted', page: '1', pageSize: '100' }),
    !!action && action.path.endsWith('from-quotation'),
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
  const quoteOptions = [...(approved.data?.items ?? []), ...(accepted.data?.items ?? [])].map((x) => ({
    value: x.id,
    label: `${x.quotationNumber} · ${x.customerName ?? x.customerCode ?? ''} · ${words(x.status)}`,
  }));
  const fromQuote: ActionSpec = {
    title: 'Contract from a quotation',
    description:
      'Copies the customer, currency, payment terms and priced lines of an approved or accepted quotation.',
    schema: 'CreateContractFromQuotationRequest',
    autoNumber: { field: 'contractNumber', prefix: 'CT' },
    required: ['quotationId', 'contractNumber', 'contractName', 'effectiveFrom', 'effectiveTo'],
    initial: { effectiveFrom: today(), effectiveTo: addDays(today(), 364) },
    options: { quotationId: quoteOptions },
    check: (b) =>
      String(b.effectiveTo) < String(b.effectiveFrom) ? 'The end date is before the start date.' : undefined,
    path: `${CONTRACTS}/from-quotation`,
    submitLabel: 'Create contract',
    done: 'Contract created',
    onDone: open,
  };
  const rows = view === 'due' ? (due.data ?? []) : (list.data?.items ?? []);
  const q = view === 'due' ? due : list;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer contracts"
        description="Agreed prices and terms for a period. Active contracts supply rates to quotations and orders."
        actions={
          can('contract.manage') ? (
            <div className="flex flex-wrap gap-2">
              {can('quotation.view') ? (
                <Button variant="secondary" onClick={() => setAction(fromQuote)}>
                  From quotation
                </Button>
              ) : null}
              <Button
                icon={<Plus aria-hidden="true" />}
                onClick={() =>
                  setAction({
                    title: 'New contract',
                    description: 'Add the agreed service prices on the next screen, then activate it.',
                    schema: 'CreateContractRequest',
                    autoNumber: { field: 'contractNumber', prefix: 'CT' },
                    include: [
                      'contractNumber',
                      'contractName',
                      'customerId',
                      'currency',
                      'effectiveFrom',
                      'effectiveTo',
                      'paymentTermsDays',
                      'commercialTerms',
                      'contractDescription',
                      'fuelSurchargePct',
                      'minimumMonthlyStorage',
                      'storageFreeDays',
                      'remarks',
                    ],
                    required: [
                      'contractNumber',
                      'contractName',
                      'customerId',
                      'currency',
                      'effectiveFrom',
                      'effectiveTo',
                    ],
                    initial: { currency: 'AED', effectiveFrom: today(), effectiveTo: addDays(today(), 364) },
                    lookups: { customerId: CUSTOMER, currency: CURRENCY },
                    extra: { sourceQuotationId: null, sourceQuotationRevisionNumber: null, lines: null },
                    check: (b) =>
                      String(b.effectiveTo) < String(b.effectiveFrom)
                        ? 'The end date is before the start date.'
                        : undefined,
                    path: CONTRACTS,
                    submitLabel: 'Create',
                    done: 'Contract created',
                    onDone: open,
                  })
                }
              >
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
        rows={rows}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle={view === 'due' ? 'No contracts end in that period' : 'No contracts'}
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
        ]}
        footer={
          view === 'all' && list.data ? (
            <Pagination page={page} pageSize={PAGE} total={list.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      <ActionDialog
        action={action?.path.endsWith('from-quotation') ? fromQuote : action}
        onClose={() => setAction(undefined)}
        write={write}
      />
    </div>
  );
}
