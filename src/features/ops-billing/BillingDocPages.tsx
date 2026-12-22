import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { ErrorNote } from '@/features/master-data/master-ui';
import { useNames } from '@/features/ops-shared/LineGrid';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import {
  BILL,
  availableAmt,
  availableQty,
  billKey,
  money,
  num,
  rememberPrep,
  useBillCan,
  useBillWrite,
  words,
  type ChargeDetail,
  type Preparation,
} from './billing-api';
import { FinNote, StateBadge } from './BillingPage';
import { LinkedInvoices } from './billing-delta';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { FromBillingInvoiceButton } from '@/features/finance/FromBillingInvoice';

const CUSTOMER = { resource: 'customers', value: 'id' };
const VENDOR = { resource: 'vendors', value: 'id' };

function useBillDoc<T>(kind: 'charges' | 'preparations') {
  const { id } = useParams({ strict: false });
  const docId = String(id ?? '');
  const q = useQuery<T>({
    queryKey: [...billKey, `${BILL}/${kind}/${encodeURIComponent(docId)}`],
    enabled: !!docId,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(`${BILL}/${kind}/${encodeURIComponent(docId)}`, { signal }),
  });
  return { id: docId, q };
}

function Frame<T>({
  q,
  what,
  children,
}: {
  q: { data?: T; error: unknown };
  what: string;
  children: (t: T) => ReactNode;
}) {
  const crumbs = [{ label: 'Billing workbench', to: '/ops/billing' }, { label: what }];
  if (q.error)
    return (
      <div>
        <PageHeader title={what} crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title={`Loading ${what.toLowerCase()}…`} />;
  return <div className="space-y-5">{children(q.data)}</div>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardBody>
        <h2 className="mb-3 text-title-s font-semibold">{title}</h2>
        {children}
      </CardBody>
    </Card>
  );
}

const table = (caption: string, rows: Row[], columns: Column<Row>[], empty = 'None') => (
  <DataTable
    caption={caption}
    rows={rows}
    rowKey={(r) => String(r.id)}
    emptyTitle={empty}
    columns={columns}
  />
);

/** GET /charges/{id}; POST /charges/{id}/correct. */
export function ChargePage() {
  const { id, q } = useBillDoc<ChargeDetail>('charges');
  const can = useBillCan();
  const write = useBillWrite();
  const customers = useNames(CUSTOMER);
  const vendors = useNames(VENDOR);
  const [action, setAction] = useState<ActionSpec>();
  return (
    <Frame q={q} what="Charge">
      {(x) => {
        const c = x.charge;
        const held = Number(c.reservedQuantity) > 0 || Number(c.reservedAmount) > 0;
        const party =
          c.direction === 'VendorObligation'
            ? (vendors[String(c.vendorId)] ?? d(c.vendorId))
            : (customers[String(c.customerId)] ?? d(c.customerId));
        return (
          <>
            <PageHeader
              title={`Charge ${c.chargeNumber}`}
              description={`${party} · ${words(c.direction)}`}
              crumbs={[{ label: 'Billing workbench', to: '/ops/billing' }, { label: c.chargeNumber }]}
              meta={
                <div className="flex flex-wrap gap-2">
                  <StateBadge s={c.eligibilityState} />
                  <StateBadge s={c.taxReadinessStatus} />
                </div>
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={c.chargeNumber} />
                  {can('correct') && c.eligibilityState !== 'Superseded' ? (
                    <Button
                      variant="secondary"
                      disabled={held}
                      title={held ? 'Release its reservation first' : undefined}
                      onClick={() =>
                        setAction({
                          title: 'Correct charge',
                          description:
                            'The amount is recalculated from the quantity at the charge’s rate. An unbilled charge is replaced by a corrected one; a billed charge records a correction for Accounts.',
                          schema: 'CorrectBillableChargeRequest',
                          include: [
                            'correctedQuantity',
                            'reason',
                            'correctionSourceType',
                            'evidenceReference',
                            ...(can('override_apply') ? ['correctedAmount', 'manualOverrideApproved'] : []),
                          ],
                          required: ['correctedQuantity', 'reason', 'correctionSourceType'],
                          initial: { correctedQuantity: c.eligibleQuantity },
                          extra: {
                            concurrencyStamp: c.concurrencyStamp,
                            correctionEventKey: newIdempotencyKey(),
                            correctionSourceId: null,
                            ...(can('override_apply') ? {} : { correctedAmount: null }),
                          },
                          check: (b) =>
                            b.manualOverrideApproved && !String(b.evidenceReference ?? '').trim()
                              ? 'An amount override needs an evidence reference.'
                              : undefined,
                          path: `${BILL}/charges/${encodeURIComponent(id)}/correct`,
                          submitLabel: 'Save correction',
                          done: 'Charge corrected',
                        })
                      }
                    >
                      Correct
                    </Button>
                  ) : null}
                </div>
              }
            />
            <FinNote />
            {held ? (
              <p role="status" className="text-body-s text-fg-muted">
                This charge is reserved in a preparation. Cancel the preparation to correct it.
              </p>
            ) : null}
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Source', value: `${words(c.chargeSourceModule)} · ${d(c.chargeTypeCode)}` },
                  { label: 'Pricing', value: words(c.pricingDimension) },
                  { label: 'Period', value: c.periodStart ? `${c.periodStart} → ${d(c.periodEnd)}` : '—' },
                  { label: 'Quantity', value: `${num(c.eligibleQuantity)} ${d(c.uomCode)}` },
                  { label: 'Rate', value: money(c.unitRate, c.currencyCode) },
                  { label: 'Amount', value: money(c.eligibleAmount, c.currencyCode) },
                  { label: 'Reserved', value: `${num(c.reservedQuantity)} · ${money(c.reservedAmount)}` },
                  { label: 'Invoiced', value: `${num(c.allocatedQuantity)} · ${money(c.allocatedAmount)}` },
                  {
                    label: 'Unbilled',
                    value: `${num(availableQty(c))} · ${money(availableAmt(c), c.currencyCode)}`,
                  },
                  {
                    label: 'Job',
                    value: c.jobId ? (
                      <Link to="/ops/jobs/$jobId" params={{ jobId: c.jobId }} className="text-link">
                        Open job
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                  { label: 'Created', value: dt(c.createdAtUtc) },
                  {
                    label: 'Replaces',
                    value: c.parentChargeId ? (
                      <Link
                        to="/ops/billing/charges/$id"
                        params={{ id: String(c.parentChargeId) }}
                        className="text-link"
                      >
                        Earlier charge
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                ]}
              />
            </Panel>
            <Panel title="Where it came from">
              {table('Source links', x.sourceLinks, [
                { key: 't', header: 'Source', cell: (r) => words(r.sourceType) },
                { key: 'r', header: 'Reference', cell: (r) => d(r.sourceReference ?? r.sourceId) },
                { key: 'q', header: 'Quantity', cell: (r) => num(r.contributedQuantity) },
                { key: 'a', header: 'Amount', cell: (r) => money(r.contributedAmount) },
              ])}
            </Panel>
            <Panel title="Corrections">
              {table('Corrections', x.adjustments, [
                {
                  key: 'q',
                  header: 'Quantity',
                  cell: (r) => `${num(r.originalQuantity)} → ${num(r.correctedQuantity)}`,
                },
                {
                  key: 'a',
                  header: 'Amount',
                  cell: (r) => `${money(r.originalAmount)} → ${money(r.correctedAmount)}`,
                },
                { key: 'r', header: 'Reason', cell: (r) => d(r.reason) },
                { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
                {
                  key: 'n',
                  header: 'New charge',
                  hideOnMobile: true,
                  cell: (r) =>
                    r.adjustedChargeId && r.adjustedChargeId !== c.id ? (
                      <Link
                        to="/ops/billing/charges/$id"
                        params={{ id: String(r.adjustedChargeId) }}
                        className="text-link"
                      >
                        Open
                      </Link>
                    ) : (
                      '—'
                    ),
                },
              ])}
            </Panel>
            <Panel title="Reservations and invoices">
              {table('Reservations', x.reservations, [
                {
                  key: 'p',
                  header: 'Preparation',
                  cell: (r) => (
                    <Link
                      to="/ops/billing/preparations/$id"
                      params={{ id: String(r.preparationSessionId) }}
                      className="text-link"
                    >
                      Open preparation
                    </Link>
                  ),
                },
                {
                  key: 'q',
                  header: 'Reserved',
                  cell: (r) => `${num(r.reservedQuantity)} · ${money(r.reservedAmount)}`,
                },
                {
                  key: 'rem',
                  header: 'Remaining',
                  cell: (r) => `${num(r.remainingQuantity)} · ${money(r.remainingAmount)}`,
                },
                { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
              ])}
              <div className="mt-4">
                {table(
                  'Invoice allocations',
                  x.allocations,
                  [
                    {
                      key: 'i',
                      header: 'Invoice',
                      cell: (r) => d(r.externalInvoiceNumber ?? r.externalInvoiceId),
                    },
                    { key: 'q', header: 'Quantity', cell: (r) => num(r.allocatedQuantity) },
                    { key: 'a', header: 'Amount', cell: (r) => money(r.allocatedAmount, r.currencyCode) },
                    {
                      key: 's',
                      header: 'Status',
                      cell: (r) => <Badge tone="neutral">{words(r.allocationStatus)}</Badge>,
                    },
                  ],
                  'Not invoiced yet',
                )}
              </div>
            </Panel>
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </Frame>
  );
}

/** GET /preparations/{id}; POST /preparations/{id}/cancel (releases the reservations). */
export function PreparationPage() {
  const { id, q } = useBillDoc<Preparation>('preparations');
  const can = useBillCan();
  const write = useBillWrite();
  const customers = useNames(CUSTOMER);
  const vendors = useNames(VENDOR);
  const [action, setAction] = useState<ActionSpec>();
  const number = q.data?.session.preparationNumber;
  useEffect(() => {
    if (number) rememberPrep(id, number);
  }, [id, number]);
  return (
    <Frame q={q} what="Preparation">
      {(p) => {
        const s = p.session;
        const party = s.vendorId
          ? (vendors[String(s.vendorId)] ?? d(s.vendorId))
          : (customers[String(s.customerId)] ?? d(s.customerId));
        return (
          <>
            <PageHeader
              title={`Preparation ${d(s.preparationNumber)}`}
              description={`${party} · ${words(s.direction)}`}
              crumbs={[
                { label: 'Billing workbench', to: '/ops/billing' },
                { label: String(s.preparationNumber ?? 'Preparation') },
              ]}
              meta={<StateBadge s={s.status} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(s.preparationNumber ?? 'Preparation')} />
                  <FromBillingInvoiceButton
                    preparationId={id}
                    customerId={s.vendorId ? undefined : s.customerId}
                    currency={s.currencyCode}
                    status={s.status}
                  />
                  {s.status === 'Reserved' && can('release') ? (
                    <Button
                      variant="danger"
                      onClick={() =>
                        setAction({
                          title: 'Cancel preparation',
                          description:
                            'Releases every remaining reservation so the charges can be billed again.',
                          schema: 'CancelPreparationRequest',
                          include: ['reason'],
                          required: ['reason'],
                          extra: { concurrencyStamp: s.concurrencyStamp },
                          path: `${BILL}/preparations/${encodeURIComponent(id)}/cancel`,
                          submitLabel: 'Cancel preparation',
                          tone: 'danger',
                          cancelLabel: 'Keep preparation',
                          done: 'Preparation cancelled',
                        })
                      }
                    >
                      Cancel preparation
                    </Button>
                  ) : null}
                </div>
              }
            />
            <FinNote />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Billing date', value: d(s.requestedBillingDate) },
                  { label: 'Subtotal', value: money(s.operationalSubtotal, s.currencyCode) },
                  { label: 'VAT', value: words(s.taxReadinessStatus) },
                  { label: 'Grouping', value: words(s.groupingDimension) },
                  { label: 'Payment terms', value: d(s.paymentTermsSnapshot) },
                  { label: 'Billing address', value: d(s.billingAddressSnapshot) },
                  { label: 'Created', value: dt(s.createdAtUtc) },
                  {
                    label: 'Cancelled',
                    value: s.cancelledAtUtc ? `${dt(s.cancelledAtUtc)} · ${d(s.cancelReason)}` : '—',
                  },
                ]}
              />
            </Panel>
            {p.warnings.length ? (
              <StatusMessage
                kind="empty"
                title="Check before invoicing"
                description={p.warnings.join(' · ')}
              />
            ) : null}
            <Panel title="Charges in this preparation">
              {table(
                'Charges in this preparation',
                p.lines.map((l) => ({ ...l, id: l.chargeId })),
                [
                  {
                    key: 'c',
                    header: 'Charge',
                    cell: (r) => (
                      <Link
                        to="/ops/billing/charges/$id"
                        params={{ id: String(r.chargeId) }}
                        className="font-medium text-link"
                      >
                        {d(r.chargeNumber)}
                      </Link>
                    ),
                  },
                  { key: 'p', header: 'Pricing', hideOnMobile: true, cell: (r) => words(r.pricingDimension) },
                  {
                    key: 'q',
                    header: 'Selected',
                    cell: (r) => `${num(r.selectedQuantity)} ${d(r.uomCode)}`,
                  },
                  {
                    key: 'a',
                    header: 'Amount',
                    align: 'right',
                    cell: (r) => money(r.selectedAmount, r.currencyCode),
                  },
                  { key: 'v', header: 'VAT', hideOnMobile: true, cell: (r) => words(r.taxReadinessStatus) },
                ],
              )}
            </Panel>
            <Panel title="Linked invoices">
              <LinkedInvoices rows={p.linkedInvoices ?? []} />
            </Panel>
            <Panel title="Reserved charges">
              {table('Reserved charges', p.reservations, [
                {
                  key: 'c',
                  header: 'Charge',
                  cell: (r) => (
                    <Link
                      to="/ops/billing/charges/$id"
                      params={{ id: String(r.chargeId) }}
                      className="font-medium text-link"
                    >
                      Open charge
                    </Link>
                  ),
                },
                {
                  key: 'q',
                  header: 'Reserved',
                  cell: (r) => `${num(r.reservedQuantity)} · ${money(r.reservedAmount, r.currencyCode)}`,
                },
                {
                  key: 'u',
                  header: 'Invoiced',
                  cell: (r) => `${num(r.consumedQuantity)} · ${money(r.consumedAmount)}`,
                },
                {
                  key: 'rel',
                  header: 'Released',
                  hideOnMobile: true,
                  cell: (r) => `${num(r.releasedQuantity)} · ${money(r.releasedAmount)}`,
                },
                { key: 's', header: 'Status', cell: (r) => <StateBadge s={r.status} /> },
              ])}
            </Panel>
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </Frame>
  );
}
