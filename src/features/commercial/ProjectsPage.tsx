import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import type { Row } from '@/features/ops-shared/ops-ui';
import { CUSTOMER, money, span, useComCan, useComGet, withQuery, words, type Paged } from './commercial-api';
import { PROJECTS, PROJECT_STATUSES, type Project } from './contract-api';
import { StatusBadge } from './ContractsPage';
import { actionsColumn } from '@/shared/ui/RowActions';

const PAGE = 25;

/** OP005.01 — GET /projects (search, customer, status); New project (CEE:484-531). */
export function ProjectsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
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
  return (
    <>
      <ListPage
        title="Customer projects"
        description="Customer engagements with milestones; jobs and orders are linked to them."
        views={statusViews('Customer projects', PROJECT_STATUSES, (s) => words(s))}
        view={status}
        onView={reset(setStatus)}
        newLabel="New project"
        onNew={can('project.manage') ? () => void navigate({ to: '/crm/projects/new' }) : undefined}
        exportName="Projects"
        search={search}
        onSearch={reset(setSearch)}
        searchPlaceholder="Project code or name…"
        filterCount={customerId ? 1 : 0}
        onClearFilters={() => reset(setCustomerId)('')}
        filters={
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={customerId}
            onChange={reset(setCustomerId)}
            allLabel="All customers"
          />
        }
      >
        {q.error ? <ErrorNote error={q.error} /> : null}
        <DataTable
          caption="Projects"
          rows={q.data?.items ?? []}
          loading={q.isPending}
          rowKey={(r) => r.id}
          onRowClick={(r) => open(r)}
          emptyTitle="No projects"
          emptyDescription="A project groups the orders and jobs of one customer engagement."
          columns={[
            {
              key: 'p',
              header: 'Dates',
              hideOnMobile: true,
              cell: (r) => <span className="whitespace-nowrap">{span(r.startDate, r.endDate)}</span>,
            },
            {
              key: 'n',
              header: 'Project',
              cell: (r) => (
                <div>
                  <Link to="/crm/projects/$id" params={{ id: r.id }} className={numberLinkClass}>
                    {r.projectCode}
                  </Link>
                  <span className="block text-caption text-fg-muted">{r.projectName}</span>
                  <MobileMeta>{r.customerName ?? r.customerCode ?? '—'}</MobileMeta>
                </div>
              ),
            },
            { key: 'k', header: 'Contract', hideOnMobile: true, cell: (r) => r.contractNumber ?? '—' },
            {
              key: 'c',
              header: 'Customer',
              hideOnMobile: true,
              cell: (r) => r.customerName ?? r.customerCode ?? '—',
            },
            { key: 's', header: 'Status', hideOnMobile: true, cell: (r) => <StatusBadge s={r.status} /> },
            {
              key: 'r',
              header: 'Estimated revenue',
              align: 'right',
              cell: (r) => (
                <>
                  <span className="whitespace-nowrap">{money(r.estimatedRevenue, r.currency)}</span>
                  <MobileMeta>
                    <StatusBadge s={r.status} />
                  </MobileMeta>
                </>
              ),
            },
            ...(costs
              ? [
                  {
                    key: 'm',
                    header: 'Estimated margin',
                    align: 'right' as const,
                    hideOnMobile: true,
                    cell: (r: Project) => (
                      <span className="whitespace-nowrap">{money(r.estimatedMargin, r.currency)}</span>
                    ),
                  },
                ]
              : []),
            actionsColumn<Project>(
              (r) => r.projectCode,
              (r) => [
                { kind: 'open', to: '/crm/projects/$id', params: { id: r.id } },
                // Same rule as the detail page's Edit button (commercial.project.manage).
                can('project.manage') && {
                  kind: 'edit',
                  to: '/crm/projects/$id/edit',
                  params: { id: r.id },
                },
              ],
            ),
          ]}
          footer={
            q.data ? (
              <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </ListPage>
    </>
  );
}
