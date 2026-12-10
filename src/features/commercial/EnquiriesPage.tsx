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
import { emptyText } from './commercial-ui';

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
  const filtered = !!(search.trim() || customerId || pipelineId || status || dueBefore);
  const clear = () => {
    setSearch('');
    setCustomerId('');
    setPipelineId('');
    setStatus('');
    setDueBefore('');
    setPage(1);
  };
  const followUp = (e: Enquiry) =>
    e.nextFollowUpDate ? `${day(e.nextFollowUpDate)}${e.nextAction ? ` · ${e.nextAction}` : ''}` : '—';
  return (
    <div className="space-y-5">
      <PageHeader
        title="Enquiries"
        description="Customer and prospect requests, from first contact to quotation."
        actions={
          create ? (
            <Button icon={<Plus aria-hidden="true" />} onClick={newEnquiry}>
              New enquiry
            </Button>
          ) : null
        }
      />
      <Tabs
        label="View"
        value={view}
        onChange={(v) => setView(v as 'list' | 'board')}
        items={[
          { value: 'list', label: 'List' },
          { value: 'board', label: 'Stage board' },
        ]}
      />
      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <TextField
              label="Search"
              placeholder="Number, subject, customer…"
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
            <LookupPick
              label="Pipeline"
              spec={PIPELINE}
              value={pipelineId}
              onChange={reset(setPipelineId)}
              allLabel="All pipelines"
            />
            <PickField
              label="Status"
              options={[
                { value: '', label: 'All' },
                ...ENQUIRY_STATUSES.map((s) => ({ value: s, label: words(s) })),
              ]}
              value={status}
              onChange={reset(setStatus)}
            />
            <TextField
              label="Follow-up due before"
              type="date"
              value={dueBefore}
              onChange={(e) => reset(setDueBefore)(e.target.value)}
            />
          </div>
        </CardBody>
      </Card>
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
                        <Link to="/crm/enquiries/$id" params={{ id: e.id }} className="font-medium text-link">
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
          exportName="Enquiries"
          rows={items}
          loading={q.isPending}
          rowKey={(e) => e.id}
          emptyTitle="No enquiries"
          emptyDescription={emptyText({
            filtered,
            onClear: clear,
            hint: 'Log every customer or prospect request here, then convert it to a quotation.',
            cta: create ? (
              <Button size="sm" onClick={newEnquiry}>
                New enquiry
              </Button>
            ) : undefined,
          })}
          columns={[
            {
              key: 'n',
              header: 'Enquiry',
              cell: (e) => (
                <div>
                  <Link
                    to="/crm/enquiries/$id"
                    params={{ id: e.id }}
                    className="font-medium text-link"
                    aria-label={`Open ${e.enquiryNumber}`}
                  >
                    {e.enquiryNumber}
                  </Link>
                  <span className="block text-caption text-fg-muted">{e.subject}</span>
                </div>
              ),
            },
            { key: 'p', header: 'Customer', cell: party },
            { key: 'd', header: 'Date', hideOnMobile: true, cell: (e) => day(e.enquiryDate) },
            { key: 'st', header: 'Stage', hideOnMobile: true, cell: (e) => d(e.currentStageName) },
            {
              key: 'f',
              header: 'Next follow-up',
              hideOnMobile: true,
              cell: followUp,
            },
            { key: 's', header: 'Status', cell: (e) => <EnquiryStatus s={e.status} /> },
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
    </div>
  );
}
