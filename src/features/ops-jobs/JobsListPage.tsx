import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { formatDate } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import { JobCreateForm } from './JobCreateForm';
import { OPERATIONAL_STATUSES, statusLabel, statusTone, useJobs, type JobListItem } from './jobs-api';
import { usePrintRowAction } from '@/features/ops-shared/row-print';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE_SIZE = 25;

const party = (r: JobListItem) => r.customerName ?? r.customerCode ?? '—';
const JobStatus = ({ r }: { r: JobListItem }) => (
  <Badge tone={statusTone(r.operationalStatus)}>{statusLabel(r.operationalStatus)}</Badge>
);

const columns: Column<JobListItem>[] = [
  {
    key: 'date',
    header: 'Date',
    hideOnMobile: true,
    cell: (r) => <span className="whitespace-nowrap">{formatDate(r.jobDate)}</span>,
  },
  {
    key: 'number',
    header: 'Job',
    cell: (r) => (
      <div>
        <Link to="/ops/jobs/$jobId" params={{ jobId: r.id }} className={numberLinkClass}>
          {r.jobNumber}
        </Link>
        <MobileMeta>
          {party(r)} · {formatDate(r.jobDate)}
        </MobileMeta>
      </div>
    ),
  },
  {
    key: 'ref',
    header: 'Reference',
    hideOnMobile: true,
    cell: (r) =>
      r.sourceType === 'Direct'
        ? 'Direct job'
        : `${r.sourceType === 'SalesOrder' ? 'Sales order' : 'Contract'} ${r.salesOrderNumber ?? r.contractNumber ?? ''}`,
  },
  {
    key: 'customer',
    header: 'Customer / scope',
    hideOnMobile: true,
    cell: (r) => (
      <div className="min-w-48">
        <p>{party(r)}</p>
        <p className="mt-0.5 text-caption text-fg-muted">
          {[r.primaryServiceName, ...(r.serviceCategories ?? [])].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <JobStatus r={r} />
        <span className="hidden text-caption text-fg-muted md:inline">
          Billing: {statusLabel(r.billingStatus)}
        </span>
      </div>
    ),
  },
  {
    key: 'progress',
    header: 'Progress',
    hideOnMobile: true,
    align: 'right',
    cell: (r) => <span className="tabular-nums">{Number(r.completionProgressPercent ?? 0).toFixed(0)}%</span>,
  },
];

/** OP007.01 Job list (live). Work Order = Job. */
export function JobsListPage() {
  const { principal } = useSession();
  const navigate = useNavigate();
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const list = useJobs({ search, status, page, pageSize: PAGE_SIZE });
  const canCreate = hasPermission(principal, 'operations.job.manage');
  const printAction = usePrintRowAction<JobListItem>(
    'JOB_CARD',
    (r) => r.id,
    (r) => r.jobNumber,
  );
  if (!hasPermission(principal, 'operations.job.view'))
    return (
      <div>
        <PageHeader title="Jobs" />
        <StatusMessage kind="denied" title="You do not have permission to view jobs" />
      </div>
    );
  return (
    <>
      <ListPage
        title="Jobs"
        description="Every operational job (work order) — direct, from a sales order or from a contract."
        views={statusViews('Jobs', OPERATIONAL_STATUSES, statusLabel, 'All')}
        view={status}
        onView={(s) => {
          setStatus(s);
          setPage(1);
        }}
        newLabel="New job"
        onNew={canCreate ? () => setCreating(true) : undefined}
        search={search}
        onSearch={(q) => {
          setSearch(q);
          setPage(1);
        }}
        searchPlaceholder="Job number, customer…"
      >
        {list.error ? <ErrorNote error={list.error} /> : null}
        {list.error ? null : (
          <DataTable
            caption="Jobs"
            columns={[
              ...columns,
              actionsColumn<JobListItem>(
                (r) => r.jobNumber,
                (r) => [
                  { kind: 'open', to: '/ops/jobs/$jobId', params: { jobId: r.id } },
                  // Same rule as the detail page's Edit button (draft + manage permission).
                  r.operationalStatus === 'Draft' &&
                    canCreate && {
                      kind: 'edit',
                      to: '/ops/jobs/$jobId',
                      params: { jobId: r.id },
                      search: EDIT_SEARCH,
                    },
                  printAction(r),
                ],
              ),
            ]}
            rows={list.data?.items}
            loading={list.isPending}
            rowKey={(r) => r.id}
            onRowClick={(r) => void navigate({ to: '/ops/jobs/$jobId', params: { jobId: r.id } })}
            emptyTitle={search || status !== 'All' ? 'No jobs match' : 'No jobs yet'}
            emptyDescription="Jobs created directly, from a sales order or from a contract appear here."
            footer={
              list.data ? (
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={list.data.totalCount}
                  onPageChange={setPage}
                />
              ) : undefined
            }
          />
        )}
      </ListPage>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New job" size="xl">
        {creating ? (
          <JobCreateForm
            onDone={(id) => {
              setCreating(false);
              if (id) void navigate({ to: '/ops/jobs/$jobId', params: { jobId: id } });
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}
