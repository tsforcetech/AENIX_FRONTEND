import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { FileUp, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { ButtonLink } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { SelectField } from '@/shared/ui/Field';
import { ListToolbar } from '@/shared/ui/ListToolbar';
import { PageHeader } from '@/shared/ui/PageHeader';
import { formatDateTime, formatNumber } from '@/shared/utils/format';
import { useNames } from '@/features/ops-shared/LineGrid';
import { CUSTOMER, WAREHOUSE } from '@/features/ops-warehouse/wh-api';
import { PERM, docLabel, importsApi, importsKey, type ImportBatch } from './imports-api';
import { CheckBadge, ImportStatusBadge, useCan, useCapabilities } from './imports-ui';

const PAGE_SIZE = 25;
const STATUS_TABS = [
  { value: 'All', label: 'All' },
  { value: 'Pending', label: 'Not confirmed' },
  { value: 'Confirmed', label: 'Imported' },
  { value: 'PartiallyConfirmed', label: 'Partly imported' },
  { value: 'Cancelled', label: 'Cancelled' },
];

/** /imports — import centre: history of import batches, start a new import, mapping profiles. */
export function ImportsPage() {
  const can = useCan();
  const navigate = useNavigate();
  const caps = useCapabilities();
  const [status, setStatus] = useState('All');
  const [docType, setDocType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const q = useQuery({
    queryKey: [...importsKey, 'batches', status, docType, search, page],
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      importsApi.listBatches(
        {
          confirmationStatus: status === 'All' ? undefined : status,
          documentType: docType || undefined,
          filename: search.trim() || undefined,
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
  });
  const columns: Column<ImportBatch>[] = [
    {
      key: 'file',
      header: 'File',
      cell: (b) => (
        <div>
          <span className="font-medium">{b.sourceFileName}</span>
          {b.sourceDocumentRef ? (
            <span className="block text-caption text-fg-muted">Ref {b.sourceDocumentRef}</span>
          ) : null}
        </div>
      ),
    },
    { key: 'type', header: 'What', cell: (b) => docLabel(b.documentType) },
    {
      key: 'party',
      header: 'Customer · warehouse',
      hideOnMobile: true,
      cell: (b) => `${customers[b.customerId] ?? '—'} · ${warehouses[b.warehouseId] ?? '—'}`,
    },
    {
      key: 'rows',
      header: 'Rows',
      align: 'right',
      cell: (b) => (
        <span className="tabular-nums">
          {formatNumber(b.validRows)} / {formatNumber(b.totalRows)}
          {b.errorRows ? (
            <span className="block text-caption text-danger">{formatNumber(b.errorRows)} with errors</span>
          ) : null}
        </span>
      ),
    },
    { key: 'check', header: 'Check', cell: (b) => <CheckBadge s={b.validationStatus} /> },
    { key: 'status', header: 'Status', cell: (b) => <ImportStatusBadge s={b.confirmationStatus} /> },
    { key: 'at', header: 'Started', hideOnMobile: true, cell: (b) => formatDateTime(b.createdAtUtc) },
  ];
  return (
    <div>
      <PageHeader
        title="Data imports"
        description="Bring spreadsheets into the warehouse: every row is checked before anything is created."
        actions={
          <>
            {can(PERM.mappingsView) ? (
              <ButtonLink to="/imports/mappings" variant="secondary" icon={<Settings2 aria-hidden="true" />}>
                Mapping profiles
              </ButtonLink>
            ) : null}
            {can(PERM.stage) ? (
              <ButtonLink to="/imports/new" icon={<FileUp aria-hidden="true" />}>
                New import
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <Card>
        <ListToolbar
          tabs={STATUS_TABS}
          status={status}
          onStatus={(s) => {
            setStatus(s);
            setPage(1);
          }}
          search={search}
          onSearch={(s) => {
            setSearch(s);
            setPage(1);
          }}
          searchPlaceholder="Search by file name"
          extra={
            <SelectField
              label="Kind of import"
              className="w-56"
              value={docType}
              placeholder="All kinds"
              options={(caps.data?.supportedDocumentTypes ?? []).map((t) => ({
                value: t,
                label: docLabel(t),
              }))}
              onChange={(e) => {
                setDocType(e.target.value);
                setPage(1);
              }}
            />
          }
        />
        <DataTable
          caption="Import history"
          columns={columns}
          rows={q.data?.items}
          rowKey={(b) => b.id}
          loading={q.isPending}
          error={q.error}
          onRetry={() => void q.refetch()}
          rowLabel={(b) => `Open import ${b.sourceFileName}`}
          onRowClick={(b) => void navigate({ to: '/imports/batches/$batchId', params: { batchId: b.id } })}
          emptyTitle="No imports yet"
          emptyDescription="Start a new import to bring in a product list, goods receipt, outbound request or proof of delivery."
          emptyAction={
            can(PERM.stage) ? (
              <ButtonLink to="/imports/new" icon={<FileUp aria-hidden="true" />}>
                New import
              </ButtonLink>
            ) : undefined
          }
          footer={
            q.data && q.data.totalCount > PAGE_SIZE ? (
              <Pagination page={page} pageSize={PAGE_SIZE} total={q.data.totalCount} onPageChange={setPage} />
            ) : null
          }
        />
      </Card>
    </div>
  );
}
