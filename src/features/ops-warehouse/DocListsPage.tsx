import { useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { ListPage } from '@/shared/ui/ListPage';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { actionsColumn } from '@/shared/ui/RowActions';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { d, dt, type Row } from '@/features/ops-shared/ops-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { DOC_KINDS, DOC_LISTS, docListQuery, isDocKind, type DocKind, type PagedDocs } from './doc-lists';
import { StatusBadge, useCan } from './WhCommon';
import { CUSTOMER, WAREHOUSE, WH, useWhGet, withQuery, words } from './wh-api';

const PAGE = 25;

/**
 * BE-045 document list for one kind (GRNs, release orders, dispatches, PODs, returns, transfers, counts,
 * adjustments). Server-paged and scoped; rows open the existing document pages.
 */
export function WarehouseDocList({
  kind,
  onKind,
  warehouseId: fixedWarehouse,
  customerId: fixedCustomer,
  level = 1,
}: {
  kind: DocKind;
  onKind: (k: DocKind) => void;
  /** Scope from the warehouse workspace filters (when embedded there). */
  warehouseId?: string;
  customerId?: string;
  level?: 1 | 2;
}) {
  const can = useCan();
  const navigate = useNavigate();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const spec = DOC_LISTS[kind];
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [seen, setSeen] = useState<string[]>([]);
  const allowed = can(spec.permission);
  const wid = fixedWarehouse ?? warehouseId;
  const cid = fixedCustomer ?? customerId;
  const q = useWhGet<PagedDocs>(
    withQuery(
      `${WH}/${kind}`,
      docListQuery(kind, {
        warehouseId: wid,
        customerId: cid,
        documentNumber: search,
        status,
        fromDate: from,
        toDate: to,
        page,
        pageSize: PAGE,
      }),
    ),
    allowed,
  );
  // Status choices: the values the server has returned for this kind so far (no published list).
  const found = (q.data?.items ?? []).map((r) => String(r[spec.statusField] ?? '')).filter(Boolean);
  if (found.some((s) => !seen.includes(s))) setSeen([...new Set([...seen, ...found])].sort());
  const reset = () => {
    setPage(1);
    setStatus('');
    setSeen([]);
  };
  const filterCount = [
    status,
    from,
    to,
    fixedWarehouse == null ? warehouseId : '',
    fixedCustomer == null ? customerId : '',
  ].filter(Boolean).length;
  return (
    <ListPage
      level={level}
      framed={level === 1}
      title={spec.title}
      description={
        level === 1
          ? 'Every warehouse document the server holds for the warehouses and customers you can see.'
          : undefined
      }
      crumbs={level === 1 ? [{ label: 'Warehouse', to: '/ops/warehouse' }, { label: spec.title }] : undefined}
      views={DOC_KINDS.filter((k) => can(DOC_LISTS[k].permission)).map((k) => ({
        value: k,
        label: DOC_LISTS[k].title,
      }))}
      view={kind}
      viewLabel="Document type"
      onView={(v) => {
        if (isDocKind(v)) {
          reset();
          onKind(v);
        }
      }}
      search={search}
      onSearch={(v) => {
        setSearch(v);
        setPage(1);
      }}
      searchPlaceholder="Document number…"
      exportName={spec.title}
      filterCount={filterCount}
      onClearFilters={() => {
        setStatus('');
        setFrom('');
        setTo('');
        setWarehouseId('');
        setCustomerId('');
        setPage(1);
      }}
      filters={
        <>
          {fixedWarehouse == null ? (
            <LookupPick
              label="Warehouse"
              spec={WAREHOUSE}
              value={warehouseId}
              onChange={(v) => {
                setWarehouseId(v);
                setPage(1);
              }}
              allLabel="All warehouses"
            />
          ) : null}
          {fixedCustomer == null && spec.customerField ? (
            <LookupPick
              label="Customer"
              spec={CUSTOMER}
              value={customerId}
              onChange={(v) => {
                setCustomerId(v);
                setPage(1);
              }}
              allLabel="All customers"
            />
          ) : null}
          <PickField
            label="Status"
            options={[
              { value: '', label: 'Any status' },
              ...seen.map((s) => ({ value: s, label: words(s) })),
            ]}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          />
          <TextField
            label="From"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
          <TextField
            label="To"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </>
      }
    >
      {!allowed ? (
        <StatusMessage
          kind="denied"
          title={`You do not have permission to see ${spec.title.toLowerCase()}`}
        />
      ) : (
        <>
          {q.error ? <ErrorNote error={q.error} /> : null}
          <DataTable<Row>
            caption={spec.title}
            exportName={spec.title}
            rows={q.data?.items}
            loading={q.isPending}
            rowKey={(r) => String(r.id)}
            onRowClick={(r) => void navigate({ to: spec.route, params: { id: String(r.id) } })}
            emptyTitle={`No ${spec.title.toLowerCase()}`}
            emptyDescription="Nothing matches these filters."
            columns={[
              {
                key: 'n',
                header: 'Number',
                cell: (r) => <span className="font-medium">{d(r[spec.numberField])}</span>,
              },
              {
                key: 'c',
                header: 'Customer',
                cell: (r) => (spec.customerField ? (customers[String(r[spec.customerField])] ?? '—') : '—'),
              },
              {
                key: 'w',
                header: kind === 'transfers' ? 'From → to' : 'Warehouse',
                hideOnMobile: true,
                cell: (r) =>
                  kind === 'transfers'
                    ? `${warehouses[String(r.sourceWarehouseId)] ?? '—'} → ${warehouses[String(r.destinationWarehouseId)] ?? '—'}`
                    : (warehouses[String(r[spec.warehouseField])] ?? '—'),
              },
              { key: 'dt', header: spec.dateLabel, hideOnMobile: true, cell: (r) => dt(r[spec.dateField]) },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge s={r[spec.statusField]} /> },
              actionsColumn<Row>(
                (r) => d(r[spec.numberField]),
                (r) => [{ kind: 'open', to: spec.route, params: { id: String(r.id) } }],
              ),
            ]}
            footer={
              q.data ? (
                <Pagination
                  page={page}
                  pageSize={PAGE}
                  total={Number(q.data.totalCount)}
                  onPageChange={setPage}
                />
              ) : null
            }
          />
        </>
      )}
    </ListPage>
  );
}

/** /ops/warehouse/documents/$kind — full-page list of one document kind. */
export function DocListsPage() {
  const { kind } = useParams({ strict: false });
  const navigate = useNavigate();
  const k: DocKind = isDocKind(kind) ? kind : 'grns';
  return (
    <WarehouseDocList
      key={k}
      kind={k}
      onKind={(next) => void navigate({ to: '/ops/warehouse/documents/$kind', params: { kind: next } })}
    />
  );
}
