import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { ActionDialog, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  CURRENCY,
  CUSTOMER,
  money,
  span,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
} from './commercial-api';
import {
  BILLING_PROFILE,
  CONTRACTS,
  DIVISION,
  EMPLOYEE,
  PROJECTS,
  PROJECT_STATUSES,
  PROJECT_TYPE,
  type Contract,
  type Project,
} from './contract-api';
import { emptyText } from './commercial-ui';
import { StatusBadge } from './ContractsPage';

const PAGE = 25;

/** Fields of Create/UpdateCustomerProjectRequest offered on the form; cost only with cost_manage (CES:2760-2763). */
export function projectForm(
  can: (p: string) => boolean,
  contracts: Contract[],
): Pick<ActionSpec, 'include' | 'lookups' | 'options' | 'check' | 'extra'> {
  const cost = can('project.cost_manage');
  return {
    include: [
      'projectCode',
      'projectName',
      'customerId',
      'contractId',
      'projectTypeId',
      'startDate',
      'endDate',
      'currency',
      'estimatedRevenue',
      ...(cost ? ['estimatedCost'] : []),
      'divisionId',
      'projectManagerEmployeeId',
      'billingProfileId',
      'externalCustomerReference',
      'description',
    ],
    lookups: {
      customerId: CUSTOMER,
      currency: CURRENCY,
      projectTypeId: PROJECT_TYPE,
      divisionId: DIVISION,
      projectManagerEmployeeId: EMPLOYEE,
      billingProfileId: BILLING_PROFILE,
    },
    options: {
      contractId: contracts.map((c) => ({
        value: c.id,
        label: `${c.contractNumber} · ${c.customerName ?? c.customerCode ?? ''} · ${words(c.status)}`,
      })),
    },
    extra: cost ? {} : { estimatedCost: null },
    check: (b) =>
      b.endDate && String(b.endDate) < String(b.startDate)
        ? 'The end date is before the start date.'
        : Number(b.estimatedRevenue ?? 0) < 0 || Number(b.estimatedCost ?? 0) < 0
          ? 'Estimates cannot be negative.'
          : b.contractId &&
              contracts.find((c) => c.id === b.contractId)?.customerId !== b.customerId &&
              b.customerId
            ? 'The contract belongs to a different customer.'
            : undefined,
  };
}

/** OP005.01 — GET /projects (search, customer, status); New project (CEE:484-531). */
export function ProjectsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const allowed = can('project.view');
  const q = useComGet<Paged<Project>>(
    withQuery(PROJECTS, {
      search: search.trim(),
      customerId,
      status,
      page: String(page),
      pageSize: String(PAGE),
    }),
    allowed,
  );
  const contracts = useComGet<Paged<Contract>>(
    withQuery(CONTRACTS, { page: '1', pageSize: '100' }),
    !!action && can('contract.view'),
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Customer projects" />
        <StatusMessage kind="denied" title="You do not have permission to view projects" />
      </div>
    );
  const open = (r: Row | undefined) => {
    if (r?.id) void navigate({ to: '/crm/projects/$id', params: { id: String(r.id) } });
  };
  const reset = (f: (v: string) => void) => (v: string) => {
    setPage(1);
    f(v);
  };
  const costs = can('project.cost_view');
  const spec = (): ActionSpec => ({
    title: 'New project',
    description: 'Groups the orders and jobs of one customer engagement. Link a contract to use its prices.',
    schema: 'CreateCustomerProjectRequest',
    autoNumber: { field: 'projectCode', prefix: 'PRJ' },
    required: ['projectCode', 'projectName', 'customerId', 'startDate', 'currency'],
    initial: { startDate: today(), currency: 'AED' },
    ...projectForm(can, contracts.data?.items ?? []),
    path: PROJECTS,
    submitLabel: 'Create',
    done: 'Project created',
    onDone: open,
  });
  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer projects"
        description="Customer engagements with milestones; jobs and orders are linked to them."
        actions={
          can('project.manage') ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setAction(spec())}>
              New project
            </Button>
          ) : null
        }
      />
      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Search"
              placeholder="Project code or name…"
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
            />
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={customerId}
              onChange={reset(setCustomerId)}
              allLabel="All customers"
            />
            <PickField
              label="Status"
              options={[
                { value: '', label: 'All' },
                ...PROJECT_STATUSES.map((s) => ({ value: s, label: words(s) })),
              ]}
              value={status}
              onChange={reset(setStatus)}
            />
          </div>
        </CardBody>
      </Card>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Projects"
        rows={q.data?.items ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle="No projects"
        emptyDescription={emptyText({
          filtered: !!(search.trim() || customerId || status),
          onClear: () => {
            setSearch('');
            setCustomerId('');
            setStatus('');
            setPage(1);
          },
          hint: 'A project groups the orders and jobs of one customer engagement.',
          cta: can('project.manage') ? (
            <Button size="sm" onClick={() => setAction(spec())}>
              New project
            </Button>
          ) : undefined,
        })}
        columns={[
          {
            key: 'n',
            header: 'Project',
            cell: (r) => (
              <div>
                <Link
                  to="/crm/projects/$id"
                  params={{ id: r.id }}
                  className="font-medium text-link"
                  aria-label={`Open ${r.projectCode}`}
                >
                  {r.projectCode}
                </Link>
                <span className="block text-caption text-fg-muted">{r.projectName}</span>
              </div>
            ),
          },
          { key: 'c', header: 'Customer', cell: (r) => r.customerName ?? r.customerCode ?? '—' },
          { key: 'k', header: 'Contract', hideOnMobile: true, cell: (r) => r.contractNumber ?? '—' },
          {
            key: 'p',
            header: 'Dates',
            hideOnMobile: true,
            cell: (r) => span(r.startDate, r.endDate),
          },
          {
            key: 'r',
            header: 'Estimated revenue',
            align: 'right',
            cell: (r) => money(r.estimatedRevenue, r.currency),
          },
          ...(costs
            ? [
                {
                  key: 'm',
                  header: 'Estimated margin',
                  align: 'right' as const,
                  hideOnMobile: true,
                  cell: (r: Project) => money(r.estimatedMargin, r.currency),
                },
              ]
            : []),
          { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r.status} /> },
        ]}
        footer={
          q.data ? (
            <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      <ActionDialog action={action ? spec() : undefined} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
