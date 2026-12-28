import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Zap } from 'lucide-react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DataTable, Pagination } from '@/shared/ui/DataTable';
import { ListPage, MobileMeta, numberLinkClass, statusViews } from '@/shared/ui/ListPage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import {
  COM,
  CUSTOMER,
  QUOTATION_STATUSES,
  comTone,
  day,
  money,
  useComCan,
  useComGet,
  withQuery,
  words,
  type Paged,
  type Quotation,
} from './commercial-api';
import { priceState } from '@/shared/ui/line-items';
import { useBrandedRowPrint } from './branded-print-hook';
import { actionsColumn } from '@/shared/ui/RowActions';
import { quoteLinesEditable } from './quote-lines';
import { useDeleteDocument } from './DeleteDocument';

const PAGE = 25;

export const QuoteStatus = ({ s }: { s: unknown }) =>
  s ? <Badge tone={comTone(s)}>{words(s)}</Badge> : null;

/**
 * The list total is shown only when every line is priced (FE-06): an unpriced line counts as 0 in the
 * server subtotal, so a total over unpriced lines would mislead. The list items carry their lines.
 */
export function QuoteAmount({ q }: { q: Pick<Quotation, 'lines' | 'subtotalAmount' | 'currency'> }) {
  const s = priceState(q.lines);
  if (s.kind === 'none') return <Badge tone="warning">Not priced yet</Badge>;
  if (s.kind === 'empty') return <span className="text-fg-muted">No lines yet</span>;
  if (s.kind === 'partly')
    return (
      <span className="inline-flex flex-col items-end gap-0.5">
        <Badge tone="warning">Partly priced</Badge>
        <span className="text-caption text-fg-muted">
          {s.priced} of {s.count} lines priced
        </span>
      </span>
    );
  return <>{money(q.subtotalAmount, q.currency)}</>;
}

/** OP003.01 — GET /quotations?customerId&status&page. */
export function QuotationsPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const [customerId, setCustomerId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const allowed = can('quotation.view');
  const remove = useDeleteDocument('quotations');
  const q = useComGet<Paged<Quotation>>(
    withQuery(`${COM}/quotations`, { customerId, status, page: String(page), pageSize: String(PAGE) }),
    allowed,
  );
  // Company-design printout (branded-print.ts); the system layout is on the record's Print menu.
  const printAction = useBrandedRowPrint<Quotation>('quotations', (r) => r.quotationNumber);
  if (!allowed)
    return (
      <div>
        <PageHeader title="Quotations" />
        <StatusMessage kind="denied" title="You do not have permission to view quotations" />
      </div>
    );
  const create = can('quotation.manage');
  return (
    <ListPage
      title="Quotations"
      description="Priced offers to customers: draft, submit, approve, then record the customer's acceptance."
      views={statusViews('Quotations', QUOTATION_STATUSES, words)}
      view={status}
      onView={(v) => {
        setPage(1);
        setStatus(v);
      }}
      newLabel="New quotation"
      onNew={create ? () => void navigate({ to: '/crm/quotations/new' }) : undefined}
      actions={
        create ? (
          <Button
            variant="secondary"
            icon={<Zap aria-hidden="true" />}
            onClick={() => void navigate({ to: '/crm/quotations/quick' })}
          >
            Quick quote
          </Button>
        ) : undefined
      }
      filterCount={customerId ? 1 : 0}
      onClearFilters={() => {
        setCustomerId('');
        setPage(1);
      }}
      filters={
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
      }
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable
        caption="Quotations"
        rows={q.data?.items ?? []}
        loading={q.isPending}
        rowKey={(r) => r.id}
        onRowClick={(r) => void navigate({ to: '/crm/quotations/$id', params: { id: r.id } })}
        emptyTitle="No quotations"
        emptyDescription="Quotations you create, or convert from an enquiry, appear here."
        columns={[
          { key: 'd', header: 'Date', hideOnMobile: true, cell: (r) => day(r.quotationDate) },
          {
            key: 'n',
            header: 'Quotation',
            cell: (r) => (
              <div>
                <Link to="/crm/quotations/$id" params={{ id: r.id }} className={numberLinkClass}>
                  {r.quotationNumber}
                </Link>
                {r.currentRevisionNumber > 1 ? (
                  <span className="block text-caption text-fg-muted">Revision {r.currentRevisionNumber}</span>
                ) : null}
                <MobileMeta>
                  {r.customerName ?? r.customerCode ?? '—'} · {day(r.quotationDate)}
                </MobileMeta>
              </div>
            ),
          },
          {
            key: 'r',
            header: 'Reference',
            hideOnMobile: true,
            cell: (r) => (r.enquiryNumber ? `Enquiry ${r.enquiryNumber}` : '—'),
          },
          {
            key: 'c',
            header: 'Customer',
            hideOnMobile: true,
            cell: (r) => r.customerName ?? r.customerCode ?? '—',
          },
          { key: 's', header: 'Status', hideOnMobile: true, cell: (r) => <QuoteStatus s={r.status} /> },
          { key: 'v', header: 'Valid until', hideOnMobile: true, cell: (r) => day(r.validUntil) },
          {
            key: 'a',
            header: 'Amount (before VAT)',
            align: 'right',
            cell: (r) => (
              <>
                <QuoteAmount q={r} />
                <MobileMeta>
                  <QuoteStatus s={r.status} />
                </MobileMeta>
              </>
            ),
          },
          actionsColumn<Quotation>(
            (r) => r.quotationNumber,
            (r) => [
              { kind: 'open', to: '/crm/quotations/$id', params: { id: r.id } },
              // Same rule as the detail page's Edit button (draft quotation + commercial.quotation.manage).
              quoteLinesEditable(r.status) &&
                can('quotation.manage') && {
                  kind: 'edit',
                  to: '/crm/quotations/$id/edit',
                  params: { id: r.id },
                },
              printAction(r),
              // commercial.quotation.delete, Draft only; the server also refuses a linked one (409).
              r.status === 'Draft' &&
                can('quotation.delete') && {
                  kind: 'delete',
                  onClick: () =>
                    remove.ask({ id: r.id, number: r.quotationNumber, concurrencyStamp: r.concurrencyStamp }),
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
      {remove.dialog}
    </ListPage>
  );
}
