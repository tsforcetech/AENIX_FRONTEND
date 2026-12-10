import { useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { ListToolbar, statusTabs } from '@/shared/ui/ListToolbar';
import { DocRef } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { formatDate } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import { JobCreateForm } from './JobCreateForm';
import { OPERATIONAL_STATUSES, statusLabel, statusTone, useJobs, type JobListItem } from './jobs-api';
import { usePrintColumn } from '@/features/documents/PrintButton';

const PAGE_SIZE = 25;

const columns: Column<JobListItem>[] = [
  {
    key: 'number',
    header: 'Job',
    cell: (r) => (
      <div>
        <DocRef>{r.jobNumber}</DocRef>
        <p className="mt-1 text-caption text-fg-muted">
          {r.sourceType === 'Direct'
            ? 'Direct job'
            : `From ${r.sourceType === 'SalesOrder' ? 'sales order' : 'contract'} ${r.salesOrderNumber ?? r.contractNumber ?? ''}`}
        </p>
      </div>
    ),
  },
  {
    key: 'customer',
    header: 'Customer / scope',
    cell: (r) => (
      <div className="min-w-48">
        <p className="font-medium">{r.customerName ?? r.customerCode ?? '—'}</p>
        <p className="mt-0.5 text-caption text-fg-muted">
          {[r.primaryServiceName, ...(r.serviceCategories ?? [])].filter(Boolean).join(' · ') || '—'}
        </p>
      </div>
    ),
  },
  {
    key: 'date',
    header: 'Job date',
    hideOnMobile: true,
    cell: (r) => <span className="whitespace-nowrap">{formatDate(r.jobDate)}</span>,
  },
  {
    key: 'progress',
    header: 'Progress',
    hideOnMobile: true,
    align: 'right',
    cell: (r) => <span className="tabular-nums">{Number(r.completionProgressPercent ?? 0).toFixed(0)}%</span>,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (r) => (
      <div className="flex flex-col items-start gap-1">
        <Badge tone={statusTone(r.operationalStatus)}>{statusLabel(r.operationalStatus)}</Badge>
        <span className="text-caption text-fg-muted">Billing: {statusLabel(r.billingStatus)}</span>
      </div>
    ),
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
  const printCol = usePrintColumn<JobListItem>(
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
    <div>
      <PageHeader
        title="Jobs"
        description="Every operational job (work order) — direct, from a sales order or from a contract."
        actions={
          canCreate ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>
              New job
            </Button>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          tabs={statusTabs(OPERATIONAL_STATUSES).map((t) => ({ ...t, label: statusLabel(t.label) }))}
          status={status}
          onStatus={(s) => {
            setStatus(s);
            setPage(1);
          }}
          search={search}
          onSearch={(q) => {
            setSearch(q);
            setPage(1);
          }}
          searchPlaceholder="Search jobs"
        />
        {list.error ? (
          <div className="p-5">
            <ErrorNote error={list.error} />
          </div>
        ) : (
          <DataTable
            caption="Jobs"
            exportName="Jobs"
            columns={[...columns, ...printCol]}
            rows={list.data?.items}
            loading={list.isPending}
            rowKey={(r) => r.id}
            onRowClick={(r) => void navigate({ to: '/ops/jobs/$jobId', params: { jobId: r.id } })}
            emptyTitle={search || status !== 'All' ? 'No jobs match' : 'No jobs yet'}
            emptyDescription={canCreate && !search ? 'Use “New job” to create the first one.' : undefined}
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
      </Card>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New job" size="lg">
        {creating ? (
          <JobCreateForm
            onDone={(id) => {
              setCreating(false);
              if (id) void navigate({ to: '/ops/jobs/$jobId', params: { jobId: id } });
            }}
          />
        ) : null}
      </Dialog>
    </div>
  );
}
