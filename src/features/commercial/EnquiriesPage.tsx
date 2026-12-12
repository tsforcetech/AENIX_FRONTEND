import { Link, useNavigate } from '@tanstack/react-router';
import { Columns3, List } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ListPage, MobileMeta, ViewToggle, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { d } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CUSTOMER,
  ENQUIRY_STATUSES,
  PIPELINE,
  comTone,
  day,
  useComCan,
  useComGet,
  withQuery,
  words,
  type Enquiry,
  type Paged,
  type Pipeline,
} from './commercial-api';
import { actionsColumn } from '@/shared/ui/RowActions';
import { EDIT_SEARCH } from '@/shared/ui/edit-link';

const PAGE = 25;

const party = (e: Enquiry) =>
  e.customerName ??
  e.customerCode ??
  (e.isProspect ? `${e.prospectName ?? e.companyName ?? 'Prospect'} (prospect)` : '—');

export const EnquiryStatus = ({ s }: { s: unknown }) =>
  s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null;

/** OP002.01/.02 — GET /enquiries/enhanced (search, filters, paged) as a list or a stage board. */
export function EnquiriesPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const [view, setView] = useState<'list' | 'board'>('list');
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [pipelineId, setPipelineId] = useState('');
  const [status, setStatus] = useState('');
  const [dueBefore, setDueBefore] = useState('');
  const [page, setPage] = useState(1);
  const allowed = can('enquiry.view');
  const pipelines = useComGet<Pipeline[]>(`${COM}/enquiry-pipelines`, allowed && can('config.view'));
  const board = view === 'board';
  const q = useComGet<Paged<Enquiry>>(
    withQuery(`${COM}/enquiries/enhanced`, {
      search: search.trim(),
      customerId,
      pipelineId,
      status,
      dueFollowUpBefore: dueBefore,
      page: board ? '1' : String(page),
      pageSize: board ? '100' : String(PAGE),
    }),
    allowed,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Enquiries" />
        <StatusMessage kind="denied" title="You do not have permission to view enquiries" />
      </div>
    );
  const reset = (f: (v: string) => void) => (v: string) => {
    setPage(1);
    f(v);
  };
  const pipe = pipelines.data?.find((p) => p.pipeline.id === pipelineId);
  const stages = [...(pipe?.stages ?? [])]
    .filter((s) => s.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const items = q.data?.items ?? [];
  const create = can('enquiry.manage');
  const newEnquiry = () => void navigate({ to: '/crm/enquiries/new' });
  const followUp = (e: Enquiry) =>
    e.nextFollowUpDate ? `${day(e.nextFollowUpDate)}${e.nextAction ? ` · ${e.nextAction}` : ''}` : '—';
  return (
    <ListPage
      title="Enquiries"
      description="Customer and prospect requests, from first contact to quotation."
      views={statusViews('Enquiries', ENQUIRY_STATUSES, (s) => words(s))}
      view={status}
      onView={reset(setStatus)}
      newLabel="New enquiry"
      onNew={create ? newEnquiry : undefined}
      actions={
        <ViewToggle
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List', icon: <List aria-hidden="true" /> },
            { value: 'board', label: 'Stage board', icon: <Columns3 aria-hidden="true" /> },
          ]}
        />
      }
      search={search}
      onSearch={reset(setSearch)}
      searchPlaceholder="Number, subject, customer…"
      filterCount={[customerId, pipelineId, dueBefore].filter(Boolean).length}
      onClearFilters={() => {
        setCustomerId('');
        setPipelineId('');
        setDueBefore('');
        setPage(1);
      }}
      filters={
        <>
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={customerId}
            onChange={reset(setCustomerId)}
            allLabel="All customers"
          />
          <LookupPick
            label="Pipeline"
            spec={PIPELINE}
            value={pipelineId}
            onChange={reset(setPipelineId)}
            allLabel="All pipelines"
          />
          <TextField
            label="Follow-up due before"
            type="date"
            value={dueBefore}
            onChange={(e) => reset(setDueBefore)(e.target.value)}
          />
        </>
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      {board ? (
        !pipelineId ? (
          <StatusMessage kind="empty" title="Choose a pipeline to see its stages" />
        ) : (
          <div className="grid gap-3 overflow-x-auto md:grid-flow-col md:auto-cols-[minmax(220px,1fr)]">
            {stages.map((s) => {
              const cards = items.filter((e) => e.currentStageId === s.id);
              return (
                <section
                  key={s.id}
                  aria-label={`${s.stageName} stage`}
                  className="rounded-lg border border-border-subtle bg-surface-muted p-2"
                >
                  <h2 className="mb-2 flex items-center justify-between px-1 text-body-s font-semibold">
                    <span>{s.stageName}</span>
                    <span className="text-caption text-fg-muted">
                      {cards.length} · {s.probability}%
                    </span>
                  </h2>
                  <ul className="space-y-2">
                    {cards.map((e) => (
                      <li
                        key={e.id}
                        className="rounded-md border border-border-subtle bg-surface p-2 text-body-s"
                      >
                        <Link
                          to="/crm/enquiries/$id"
                          params={{ id: e.id }}
                          className="font-medium text-brand"
                        >
                          {e.enquiryNumber}
                        </Link>
                        <p>{e.subject}</p>
                        <p className="text-caption text-fg-muted">{party(e)}</p>
                        {e.nextFollowUpDate ? (
                          <p className="text-caption text-fg-muted">Follow up {day(e.nextFollowUpDate)}</p>
                        ) : null}
                      </li>
                    ))}
                    {cards.length === 0 ? <li className="px-1 text-caption text-fg-muted">None</li> : null}
                  </ul>
                </section>
              );
            })}
          </div>
        )
      ) : (
        <DataTable
          caption="Enquiries"
          rows={items}
          loading={q.isPending}
          rowKey={(e) => e.id}
          onRowClick={(e) => void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } })}
          emptyTitle="No enquiries"
          emptyDescription="Log every customer or prospect request here, then convert it to a quotation."
          columns={[
            {
              key: 'd',
              header: 'Date',
              hideOnMobile: true,
              cell: (e) => <span className="whitespace-nowrap">{day(e.enquiryDate)}</span>,
            },
            {
              key: 'n',
              header: 'Enquiry',
              cell: (e) => (
                <div>
                  <Link to="/crm/enquiries/$id" params={{ id: e.id }} className={numberLinkClass}>
                    {e.enquiryNumber}
                  </Link>
                  <span className="block text-caption text-fg-muted">{e.subject}</span>
                  <MobileMeta>
                    {party(e)} · {day(e.enquiryDate)}
                  </MobileMeta>
                </div>
              ),
            },
            { key: 'p', header: 'Customer', hideOnMobile: true, cell: party },
            { key: 'st', header: 'Stage', hideOnMobile: true, cell: (e) => d(e.currentStageName) },
            {
              key: 'f',
              header: 'Next follow-up',
              hideOnMobile: true,
              cell: followUp,
            },
            { key: 's', header: 'Status', cell: (e) => <EnquiryStatus s={e.status} /> },
            actionsColumn<Enquiry>(
              (e) => e.enquiryNumber,
              (e) => [
                { kind: 'open', to: '/crm/enquiries/$id', params: { id: e.id } },
                // Same rule as the detail page's Edit button (commercial.enquiry.manage).
                can('enquiry.manage') && {
                  kind: 'edit',
                  to: '/crm/enquiries/$id',
                  params: { id: e.id },
                  search: EDIT_SEARCH,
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
      )}
      {board && q.data && q.data.totalCount > items.length ? (
        <p className="text-body-s text-fg-muted">
          The board shows the latest {items.length} of {q.data.totalCount}; narrow the filters to see the
          rest.
        </p>
      ) : null}
    </ListPage>
  );
}
