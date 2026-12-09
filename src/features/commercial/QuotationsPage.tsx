import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { ActionDialog, type ActionSpec } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CUSTOMER,
  QUOTATION_STATUSES,
  comTone,
  money,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';

const PAGE = 25;

export const QuoteStatus = ({ s }: { s: unknown }) =>
  s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null;

/** OP003.01 — GET /quotations?customerId&status&page. */
export function QuotationsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const write = useComWrite();
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<ActionSpec>();
  const allowed = can('quotation.view');
  const q = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { customerId, status, page: String(page), pageSize: String(PAGE) }),
    allowed,
  );
  if (!allowed)
    return (
      <div>
        <PageHeader title="Quotations" />
        <StatusMessage kind="denied" title="You do not have permission to view quotations" />
      </div>
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotations"
        description="Priced offers to customers: draft, submit, approve, then record acceptance."
        actions={
          can('quotation.manage') ? (
            <Button
              icon={<Plus aria-hidden="true" />}
              onClick={() => void navigate({ to: '/crm/quotations/new' })}
            >
              New quotation
            </Button>
          ) : null
        }
      />
      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3">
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
                ...QUOTATION_STATUSES.map((s) => ({ value: s, label: s })),
              ]}
              value={status}
              onChange={(v) => {
                setPage(1);
                setStatus(v);
              }}
            />
          </div>
        </CardBody>
      </Card>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Quotations"
        rows={q.data?.items ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        emptyTitle="No quotations"
        columns={[
          {
            key: 'n',
            header: 'Quotation',
            cell: (r) => (
              <div>
                <Link
                  to="/crm/quotations/$id"
                  params={{ id: r.id }}
                  className="font-medium text-link"
                  aria-label={`Open ${r.quotationNumber}`}
                >
                  {r.quotationNumber}
                </Link>
                <span className="block text-caption text-fg-muted">Revision {r.currentRevisionNumber}</span>
              </div>
            ),
          },
          { key: 'c', header: 'Customer', cell: (r) => r.customerName ?? r.customerCode ?? '—' },
          { key: 'd', header: 'Date', hideOnMobile: true, cell: (r) => r.quotationDate },
          { key: 'v', header: 'Valid until', hideOnMobile: true, cell: (r) => r.validUntil },
          { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.subtotalAmount, r.currency) },
          { key: 's', header: 'Status', cell: (r) => <QuoteStatus s={r.status} /> },
        ]}
        footer={
          q.data ? (
            <Pagination page={page} pageSize={PAGE} total={q.data.totalCount} onPageChange={setPage} />
          ) : null
        }
      />
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}
