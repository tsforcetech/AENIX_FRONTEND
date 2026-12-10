import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { ErrorNote } from '@/features/master-data/master-ui';
import { ActionDialog, d, dt, type ActionSpec, type Row } from '@/features/ops-shared/ops-ui';
import {
  COM,
  CURRENCY,
  PACKAGE,
  comPath,
  day,
  money,
  span,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  words,
  type Quotation,
  type QuoteLine,
} from './commercial-api';
import { NextStep } from './commercial-ui';
import { PricedLineDialog } from './PricedLineDialog';
import { QuoteStatus } from './QuotationsPage';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { LinesNote, lineActionsColumn } from '@/shared/ui/LineItems';
import { lineGate } from '@/shared/ui/line-items';
import { Copy } from 'lucide-react';

const OPEN = ['Draft', 'Submitted', 'Approved', 'Issued', 'Rejected'];

export const QUOTE_LINES_NOTE =
  "Changing or removing a line on a quotation isn't available yet. To correct it, cancel this draft and create a new quotation.";

/** OP003.02–.05 — quotation detail: lines, pricing, submit/approve/accept/cancel, revisions, preview. */
export function QuotationPage() {
  const { id } = useParams({ strict: false });
  const qid = String(id ?? '');
  const can = useComCan();
  const write = useComWrite();
  const self = comPath('quotations', qid);
  const q = useComGet<Quotation>(self, !!qid && can('quotation.view'));
  const [tab, setTab] = useState('lines');
  const revisions = useComGet<Row[]>(`${self}/revisions`, tab === 'revisions');
  const approvals = useComGet<Row[]>(`${self}/approvals`, tab === 'approvals');
  const history = useComGet<Row[]>(`${self}/status-history`, tab === 'history' && can('history.view'));
  const preview = useComGet<Row>(`${self}/preview`, tab === 'preview');
  const [action, setAction] = useState<ActionSpec>();
  const [adding, setAdding] = useState(false);
  const crumbs = [{ label: 'Quotations', to: '/crm/quotations' }];
  if (!can('quotation.view'))
    return (
      <div>
        <PageHeader title="Quotation" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to view quotations" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Quotation" crumbs={[...crumbs, { label: 'Quotation' }]} />
        <ErrorNote error={q.error} />
      </div>
    );
  const x = q.data;
  if (!x) return <StatusMessage kind="loading" title="Loading quotation…" />;
  const stamp = x.concurrencyStamp;
  const draft = x.status === 'Draft';
  const unpriced = x.lines.filter((l) => l.isUnpriced || l.rateSourceType === 'UnpricedDraft').length;
  const ready = x.lines.length > 0 && unpriced === 0;
  const quoteGate = lineGate({
    permitted: can('quotation.manage'),
    statusAllows: draft,
    supported: false,
    unsupportedReason: QUOTE_LINES_NOTE,
  });
  const viaQuery = (sub: string) => withQuery(`${self}${sub}`, { concurrencyStamp: stamp });
  return (
    <div className="space-y-5">
      <PageHeader
        title={`Quotation ${x.quotationNumber}`}
        description={x.customerName ?? x.customerCode ?? undefined}
        crumbs={[...crumbs, { label: x.quotationNumber }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <QuoteStatus s={x.status} />
            <Badge tone="neutral">Revision {x.currentRevisionNumber}</Badge>
            {unpriced ? <Badge tone="warning">{unpriced} unpriced</Badge> : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <PrintExportActions
              documents={[{ code: 'QUOTATION', label: 'Quotation' }]}
              sourceResourceId={x.id}
              sourceLabel={x.quotationNumber}
            />
            {draft && can('quotation.manage') ? (
              <Button variant={ready ? 'secondary' : 'primary'} onClick={() => setAdding(true)}>
                Add line
              </Button>
            ) : null}
            {draft && can('quotation.submit') ? (
              <Button
                variant={ready ? 'primary' : 'secondary'}
                disabled={!ready}
                title={
                  x.lines.length === 0
                    ? 'Add at least one line first.'
                    : unpriced
                      ? 'Price every line first.'
                      : undefined
                }
                onClick={() =>
                  setAction({
                    title: 'Submit for approval',
                    description:
                      'The quotation is locked for approval. Someone other than you must approve it.',
                    schema: 'SubmitQuotationRequest',
                    include: [],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/submit'),
                    submitLabel: 'Submit',
                    done: 'Submitted for approval',
                  })
                }
              >
                Submit
              </Button>
            ) : null}
            {x.status === 'Submitted' && can('quotation.approve') ? (
              <Button
                onClick={() =>
                  setAction({
                    title: 'Approve or reject',
                    description: 'You cannot approve a quotation you created or submitted.',
                    schema: 'ApproveQuotationRequest',
                    include: ['decision', 'comments'],
                    required: ['decision'],
                    choices: { decision: ['Approved', 'Rejected'] },
                    initial: { decision: 'Approved' },
                    extra: { contentFingerprint: x.contentFingerprint, concurrencyStamp: stamp },
                    path: viaQuery('/approve'),
                    submitLabel: 'Record decision',
                    done: 'Decision recorded',
                  })
                }
              >
                Approve / reject
              </Button>
            ) : null}
            {(x.status === 'Approved' || x.status === 'Issued') && can('quotation.accept') ? (
              <Button
                onClick={() =>
                  setAction({
                    title: 'Record customer acceptance',
                    description: `Valid until ${day(x.validUntil)}. Give the evidence (signed copy reference, email, PO number).`,
                    schema: 'AcceptQuotationRequest',
                    include: ['acceptanceEvidence'],
                    required: ['acceptanceEvidence'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/accept'),
                    submitLabel: 'Record acceptance',
                    done: 'Acceptance recorded',
                  })
                }
              >
                Record acceptance
              </Button>
            ) : null}
            {draft && can('quotation.manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Edit quotation',
                    schema: 'UpdateQuotationRequest',
                    method: 'put',
                    initial: { ...x },
                    lookups: { currency: CURRENCY },
                    extra: { concurrencyStamp: stamp },
                    path: self,
                    submitLabel: 'Save',
                    done: 'Quotation saved',
                  })
                }
              >
                Edit
              </Button>
            ) : null}
            {draft && can('quotation.package_manage') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'Add a service package',
                    description: 'Adds the package’s services as lines, priced by the package rules.',
                    schema: 'AddQuotationPackageRequest',
                    include: ['servicePackageId', 'quantityMultiplier', 'discountPercent', 'remarks'],
                    required: ['servicePackageId', 'quantityMultiplier'],
                    initial: { quantityMultiplier: 1 },
                    lookups: { servicePackageId: PACKAGE },
                    extra: {
                      defaultRateSourceType: null,
                      componentOverrides: null,
                      discountAmount: null,
                      concurrencyStamp: stamp,
                    },
                    path: `${self}/packages`,
                    submitLabel: 'Add package',
                    done: 'Package added',
                  })
                }
              >
                Add package
              </Button>
            ) : null}
            {OPEN.includes(x.status) && can('quotation.revise') ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setAction({
                    title: 'New revision',
                    description:
                      'Copies the lines into a new draft revision; the current one stays in the history.',
                    schema: 'CreateQuotationRevisionRequest',
                    include: ['reason'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/revisions'),
                    submitLabel: 'Create revision',
                    done: 'New revision created',
                  })
                }
              >
                New revision
              </Button>
            ) : null}
            {OPEN.includes(x.status) && can('quotation.manage') ? (
              <Button
                variant="danger"
                onClick={() =>
                  setAction({
                    title: 'Cancel quotation',
                    description:
                      'The customer can no longer accept it. This cannot be undone; give the reason.',
                    schema: 'CancelQuotationRequest',
                    include: ['reason'],
                    required: ['reason'],
                    extra: { concurrencyStamp: stamp },
                    path: viaQuery('/cancel'),
                    submitLabel: 'Cancel the quotation',
                    done: 'Quotation cancelled',
                  })
                }
              >
                Cancel quotation
              </Button>
            ) : null}
          </div>
        }
      />
      <Card>
        <CardBody>
          <DescriptionList
            columns={3}
            items={[
              { label: 'Date', value: day(x.quotationDate) },
              { label: 'Valid', value: span(x.validFrom, x.validUntil) },
              { label: 'Total (before VAT)', value: money(x.subtotalAmount, x.currency) },
              {
                label: 'Contact',
                value: [x.contactPerson, x.contactEmail, x.contactPhone].filter(Boolean).join(' · ') || '—',
              },
              { label: 'Payment terms', value: `${x.paymentTermsDays} days` },
              {
                label: 'Enquiry',
                value: x.enquiryId ? (
                  <Link to="/crm/enquiries/$id" params={{ id: x.enquiryId }} className="text-link">
                    {x.enquiryNumber ?? 'Open enquiry'}
                  </Link>
                ) : (
                  '—'
                ),
              },
              { label: 'Commercial terms', value: d(x.commercialTerms) },
              { label: 'Remarks', value: d(x.remarks) },
            ]}
          />
        </CardBody>
      </Card>
      {draft && unpriced && !can('quotation.manage') ? (
        <p role="note" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
          {unpriced} line{unpriced > 1 ? 's are' : ' is'} not priced yet. The quotation can be submitted once
          every line has a price.
        </p>
      ) : null}
      {draft && ready ? (
        <NextStep>Next: submit it for approval. Someone other than you approves it.</NextStep>
      ) : x.status === 'Submitted' ? (
        <NextStep>Waiting for approval by someone other than the person who submitted it.</NextStep>
      ) : x.status === 'Approved' || x.status === 'Issued' ? (
        <NextStep>Next: send it to the customer and record their acceptance when they agree.</NextStep>
      ) : x.status === 'Accepted' ? (
        <NextStep
          action={
            <div className="flex flex-wrap gap-2">
              {can('sales_order.view') ? (
                <ButtonLink to="/crm/sales-orders" size="sm" variant="secondary">
                  Sales orders
                </ButtonLink>
              ) : null}
              {can('contract.view') ? (
                <ButtonLink to="/crm/contracts" size="sm" variant="secondary">
                  Contracts
                </ButtonLink>
              ) : null}
            </div>
          }
        >
          Accepted. Next: order it (Sales orders → From quotation) or turn it into a contract (Contracts →
          From quotation).
        </NextStep>
      ) : null}
      <Tabs
        label="Quotation sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'lines', label: 'Lines', count: x.lines.length },
          { value: 'preview', label: 'Preview' },
          { value: 'revisions', label: 'Revisions' },
          { value: 'approvals', label: 'Approvals' },
          ...(can('history.view') ? [{ value: 'history', label: 'Status history' }] : []),
        ]}
      />
      {write.error && !action ? <ErrorNote error={write.error} /> : null}
      {tab === 'lines' && draft && can('quotation.manage') && x.lines.length ? (
        <LinesNote
          action={
            <ButtonLink
              to="/crm/quotations/new"
              search={{ copyFrom: x.id }}
              size="sm"
              variant="secondary"
              icon={<Copy aria-hidden="true" />}
            >
              Copy to new quotation
            </ButtonLink>
          }
        >
          {unpriced ? (
            <strong className="block font-semibold">
              {unpriced} line{unpriced > 1 ? 's are' : ' is'} not priced yet — the quotation can be submitted
              once every line has a price.
            </strong>
          ) : null}
          {QUOTE_LINES_NOTE} “Copy to new quotation” starts a new draft with these lines for you to correct
          and save.
        </LinesNote>
      ) : null}
      {tab === 'lines' ? (
        <DataTable
          caption="Lines"
          rows={x.lines}
          rowKey={(l) => l.id}
          emptyTitle="No lines yet"
          columns={[
            {
              key: 's',
              header: 'Service',
              cell: (l) => (
                <div>
                  <span className="font-medium">{l.description}</span>
                  <span className="block text-caption text-fg-muted">
                    {d(l.serviceCode)} · {d(l.serviceName)}
                  </span>
                </div>
              ),
            },
            { key: 'q', header: 'Quantity', cell: (l) => `${l.quantity} ${l.unitOfMeasure}` },
            { key: 'r', header: 'Rate', align: 'right', cell: (l) => money(l.unitSellingPrice, l.currency) },
            { key: 'a', header: 'Amount', align: 'right', cell: (l) => money(l.lineAmount, l.currency) },
            {
              key: 'src',
              header: 'Priced from',
              hideOnMobile: true,
              cell: (l) => (
                <Badge tone={l.rateSourceType === 'UnpricedDraft' ? 'warning' : 'neutral'}>
                  {words(l.rateSourceType)}
                </Badge>
              ),
            },
            // No line update/delete endpoint for quotations (API-ISS-027): offered disabled with the reason.
            lineActionsColumn<QuoteLine>({
              n: (l) => x.lines.indexOf(l) + 1,
              name: (l) => l.description,
              edit: () => quoteGate,
              remove: () => quoteGate,
            }),
          ]}
        />
      ) : null}
      {tab === 'preview' ? <Preview q={preview} /> : null}
      {tab === 'revisions' ? (
        <DataTable
          caption="Revisions"
          rows={revisions.data ?? []}
          loading={revisions.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No revisions"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.subtotalAmount, r.currency) },
            { key: 's', header: 'Status', cell: (r) => <QuoteStatus s={r.status} /> },
            { key: 'w', header: 'Created', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'approvals' ? (
        <DataTable
          caption="Approvals"
          rows={approvals.data ?? []}
          loading={approvals.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No decisions yet"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 'd', header: 'Decision', cell: (r) => <QuoteStatus s={r.decision} /> },
            { key: 'c', header: 'Comments', cell: (r) => d(r.approverComments) },
            { key: 'w', header: 'When', cell: (r) => dt(r.decidedAtUtc) },
          ]}
        />
      ) : null}
      {tab === 'history' ? (
        <DataTable
          caption="Status history"
          rows={history.data ?? []}
          loading={history.isPending}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history"
          columns={[
            { key: 'n', header: 'Revision', cell: (r) => String(r.revisionNumber) },
            { key: 's', header: 'Change', cell: (r) => `${words(r.fromStatus)} → ${words(r.toStatus)}` },
            { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
            { key: 'w', header: 'When', cell: (r) => dt(r.createdAtUtc) },
          ]}
        />
      ) : null}
      {adding ? (
        <PricedLineDialog
          customerId={x.customerId}
          currency={x.currency}
          effectiveDate={x.validFrom}
          manual={can('quotation.manual_price')}
          rateLookup={can('quotation.view')}
          onClose={() => setAdding(false)}
          write={write}
          submit={(l) => ({
            method: 'post',
            path: withQuery(`${COM}/quotations/${encodeURIComponent(x.id)}/lines`, {
              concurrencyStamp: x.concurrencyStamp,
            }),
            body: {
              serviceId: l.serviceId,
              description: l.description,
              quantity: l.quantity,
              unitOfMeasure: l.unitOfMeasure,
              currency: x.currency,
              pricingOverrideAuditId: null,
              remarks: null,
              concurrencyStamp: x.concurrencyStamp,
              ...l.pricing,
            },
          })}
        />
      ) : null}
      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
    </div>
  );
}

function Preview({ q }: { q: ReturnType<typeof useComGet<Row>> }) {
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data;
  if (!p) return <StatusMessage kind="loading" title="Loading preview…" />;
  const lines = (p.lines as Row[] | undefined) ?? [];
  return (
    <Card>
      <CardBody>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-title-s font-semibold">{d(p.companyName)}</p>
              <p className="text-caption text-fg-muted">
                {p.companyTrn ? `TRN ${String(p.companyTrn)}` : null}
              </p>
            </div>
            <div className="text-right text-body-s">
              <p className="font-semibold">
                Quotation {d(p.quotationNumber)} · rev {d(p.revisionNumber)}
              </p>
              <p>
                {d(p.quotationDate)} · valid {d(p.validFrom)} → {d(p.validUntil)}
              </p>
              {p.isExpired ? <Badge tone="danger">Expired</Badge> : null}
            </div>
          </div>
          <p className="text-body-s">
            To: <span className="font-medium">{d(p.customerName)}</span>
            {p.contactPerson ? ` · ${String(p.contactPerson)}` : ''}
          </p>
          <DataTable
            caption="Quoted services"
            rows={lines}
            rowKey={(r) => String(r.lineId)}
            emptyTitle="No lines"
            columns={[
              { key: 'd', header: 'Description', cell: (r) => d(r.description) },
              { key: 'q', header: 'Quantity', cell: (r) => `${d(r.quantity)} ${d(r.unitOfMeasure)}` },
              {
                key: 'r',
                header: 'Rate',
                align: 'right',
                cell: (r) => money(r.unitSellingPrice, r.currency),
              },
              { key: 'a', header: 'Amount', align: 'right', cell: (r) => money(r.lineAmount, r.currency) },
            ]}
          />
          <p className="text-right font-semibold">Subtotal {money(p.subtotalAmount, p.currency)}</p>
          <p role="note" className="text-caption text-fg-muted">
            {d(p.taxStatusNote)}
          </p>
          <p className="text-body-s">
            Payment terms: {d(p.paymentTermsDays)} days. {d(p.commercialTerms)}
          </p>
          <Button variant="secondary" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
