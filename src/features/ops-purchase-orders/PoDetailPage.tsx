import { Link, useParams } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Badge } from '@/shared/ui/Badge';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { DataTable, Pagination, type Column } from '@/shared/ui/DataTable';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { DocRef, Money } from '@/shared/ui/Money';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Tabs } from '@/shared/ui/Tabs';
import { formatDate } from '@/shared/utils/format';
import { ErrorNote, type Option } from '@/features/master-data/master-ui';
import type { Paged } from '@/features/ops-jobs/jobs-api';
import {
  ActionDialog,
  d,
  dt,
  Loadable,
  newIdempotencyKey,
  Section,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { PO_VAT_HINT, VAT_CODE_LOOKUP, VENDOR_LOOKUP } from './PoCreateForm';
import { AmendmentForm, DeleteLineConfirm, PoLineForm, VendorResponseForm } from './PoForms';
import {
  PO_PERM,
  poPath,
  poTone,
  POS,
  statusLabel,
  usePoGet,
  usePoWrite,
  type PoCostStatus,
  type PurchaseOrder,
  type PurchaseOrderLine,
} from './po-api';
import { usePrintExport } from '@/features/documents/PrintButton';
import { DocumentHeader, type HeaderAction } from '@/shared/ui/DocumentHeader';
import { lineActionsColumn } from '@/shared/ui/LineItems';
import { editLineLabel, lineGate } from '@/shared/ui/line-items';
import { OpenEditorFromLink } from '@/shared/ui/edit-link';

/**
 * OP008 purchase-order detail (live). Stamps the server checks (ProcurementService*.cs):
 *   PO stamp          — edit draft, add/delete line, submit, approve, issue, cancel balance, vendor response,
 *                       amendment draft, replace vendor, record fulfillment
 *   line stamp        — edit line
 *   amendment stamp   — submit / approve / activate amendment
 *   fulfillment stamp — verify / correct fulfillment
 *   variance stamp    — review variance
 * Segregation of duties (submitter ≠ approver, requester ≠ amendment approver) is enforced by the server.
 */

type Can = (p: string) => boolean;
type Dialogs =
  | { kind: 'line'; line?: PurchaseOrderLine }
  | { kind: 'delete-line'; line: PurchaseOrderLine }
  | { kind: 'response' }
  | { kind: 'amendment' }
  | { kind: 'preview' };

const qty = (v: unknown, uom?: string) => `${d(v)}${uom ? ` ${uom}` : ''}`;
const money = (v: unknown) => (v == null || v === '' ? '—' : <Money amount={v as number | string} />);

export function PoDetailPage() {
  const { poId } = useParams({ strict: false });
  const id = String(poId ?? '');
  const { principal } = useSession();
  const can: Can = (p) => hasPermission(principal, PO_PERM(p));
  const q = usePoGet<PurchaseOrder>(poPath(id));
  const [tab, setTab] = useState('lines');
  const [action, setAction] = useState<ActionSpec>();
  const [dialog, setDialog] = useState<Dialogs>();
  const write = usePoWrite();
  const pe = usePrintExport({
    documents: [{ code: 'PURCHASE_ORDER', label: 'Purchase order' }],
    sourceResourceId: q.data?.id,
    sourceLabel: q.data?.poNumber ?? 'Purchase order',
  });

  if (q.error)
    return (
      <div>
        <PageHeader
          title="Purchase order"
          crumbs={[{ label: 'Purchase orders', to: '/ops/purchase-orders' }, { label: 'Purchase order' }]}
        />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data) return <StatusMessage kind="loading" title="Loading purchase order…" />;
  const po = q.data;
  const st = po.commercialStatus;
  const draft = st === 'Draft';
  const issued = st === 'Issued';
  const closed = st === 'Cancelled' || st === 'Closed';
  const lifecycle = (
    label: string,
    sub: string,
    perm: string,
    description?: string,
  ): HeaderAction | undefined =>
    can(perm)
      ? {
          label,
          onClick: () =>
            setAction({
              title: `${label} ${po.poNumber}`,
              description,
              schema: 'PurchaseOrderConcurrencyRequest',
              include: [],
              extra: { concurrencyStamp: po.concurrencyStamp, reason: null },
              path: poPath(id, sub),
              submitLabel: label,
              done: `Purchase order ${po.poNumber}: ${label.toLowerCase()} done`,
            }),
        }
      : undefined;
  // One primary workflow action for the current status (UX-002-C); the rules are unchanged.
  const primary = draft
    ? lifecycle('Submit', '/submit', 'po_submit', 'Sends the draft for approval. Lines can no longer change.')
    : st === 'Submitted'
      ? lifecycle('Approve', '/approve', 'po_approve', 'The person who submitted cannot approve it.')
      : st === 'Approved'
        ? lifecycle(
            'Issue',
            '/issue',
            'po_issue',
            'Issues this version to the vendor. Its content is fingerprinted.',
          )
        : undefined;

  const lineOptions: Option[] = po.lines.map((l) => ({
    value: l.id,
    label: `${l.serviceCode ?? ''} ${l.description}`.trim(),
  }));

  // The header's Edit button and a list row's Edit link (UX-006) open the same editor, on the same rule.
  const openEdit =
    draft && can('po_manage')
      ? () =>
          setAction({
            title: 'Edit draft purchase order',
            schema: 'UpdateDraftPurchaseOrderRequest',
            include: [
              'plannedServiceStartUtc',
              'plannedServiceEndUtc',
              'deliveryLocation',
              'vatCode',
              'remarks',
            ],
            lookups: { vatCode: VAT_CODE_LOOKUP },
            hints: { vatCode: PO_VAT_HINT },
            extra: {
              concurrencyStamp: po.concurrencyStamp,
              vendorContactId: po.vendorContactId,
              vendorAddressId: po.vendorAddressId,
              commercialTermsId: po.commercialTermsId,
              paymentTermsId: po.paymentTermsId,
            },
            initial: po,
            method: 'put',
            path: poPath(id),
            submitLabel: 'Save draft',
            done: 'Draft saved',
          })
      : undefined;
  return (
    <div className="space-y-5">
      <OpenEditorFromLink onOpen={openEdit} />
      <DocumentHeader
        back={{ to: '/ops/purchase-orders', label: 'Purchase orders' }}
        title={po.poNumber}
        status={<Badge tone={poTone(st)}>{statusLabel(st)}</Badge>}
        badges={
          <>
            <Badge tone={poTone(po.vendorResponseStatus)}>
              Vendor: {statusLabel(po.vendorResponseStatus)}
            </Badge>
            <Badge tone={poTone(po.fulfillmentStatus)}>{statusLabel(po.fulfillmentStatus)}</Badge>
            <Badge tone={poTone(po.matchingStatus)}>Matching: {statusLabel(po.matchingStatus)}</Badge>
          </>
        }
        subtitle={po.vendorName ?? po.vendorCode ?? undefined}
        edit={openEdit ? { label: 'Edit', onClick: openEdit } : undefined}
        print={pe.printButton}
        primary={primary}
        moreBusy={pe.busy}
        more={[
          issued && { label: 'Vendor copy', onSelect: () => setDialog({ kind: 'preview' }) },
          issued &&
            can('vendor_replace') && {
              label: 'Replace vendor',
              onSelect: () =>
                setAction({
                  title: `Replace vendor on ${po.poNumber}`,
                  description:
                    'The unfulfilled balance moves to a new draft purchase order for the new vendor. Leave the cost blank to keep the current buying cost.',
                  schema: 'PrepareVendorReplacementRequest',
                  autoNumber: { field: 'newPoNumber', prefix: 'PO' },
                  include: [
                    'newVendorId',
                    'newPoNumber',
                    'reason',
                    'evidenceReference',
                    'rateSourceType',
                    'agreedUnitBuyingCost',
                    'manualCostReason',
                  ],
                  required: ['newVendorId', 'newPoNumber', 'reason'],
                  extra: {
                    concurrencyStamp: po.concurrencyStamp,
                    buyingRateCardId: null,
                    buyingRateLineId: null,
                    buyingRateVersion: null,
                  },
                  lookups: { newVendorId: VENDOR_LOOKUP },
                  choices: { rateSourceType: ['Manual'] },
                  path: poPath(id, '/replace-vendor'),
                  submitLabel: 'Replace vendor',
                  done: 'Vendor replacement prepared',
                  check: (b) => (b.newVendorId === po.vendorId ? 'Choose a different vendor' : undefined),
                }),
            },
          ...pe.menuItems,
          !closed &&
            can('po_cancel') && {
              label: 'Cancel balance',
              danger: true,
              onSelect: () =>
                setAction({
                  title: `Cancel balance of ${po.poNumber}`,
                  description:
                    'Cancels everything not yet fulfilled. Fulfilled quantities and their costs are kept.',
                  schema: 'PurchaseOrderConcurrencyRequest',
                  include: ['reason'],
                  required: ['reason'],
                  extra: { concurrencyStamp: po.concurrencyStamp },
                  path: poPath(id, '/cancel-balance'),
                  submitLabel: 'Cancel balance',
                  tone: 'danger',
                  cancelLabel: 'Keep order',
                  done: 'Balance cancelled',
                }),
            },
        ]}
      />
      {pe.node}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardBody>
            <DescriptionList
              columns={2}
              items={[
                { label: 'Vendor', value: d(po.vendorName ?? po.vendorCode) },
                { label: 'PO date', value: formatDate(po.poDate) },
                {
                  label: 'Source',
                  value: po.sourceType === 'DirectProcurement' ? 'Direct purchase' : 'Job vendor assignments',
                },
                {
                  label: 'Job',
                  value: po.jobId ? (
                    <Link to="/ops/jobs/$jobId" params={{ jobId: po.jobId }} className="text-brand underline">
                      {po.jobNumber ?? 'Open job'}
                    </Link>
                  ) : (
                    '—'
                  ),
                },
                { label: 'Purpose', value: d(po.procurementPurpose) },
                { label: 'Currency', value: po.currency },
                { label: 'Planned start', value: dt(po.plannedServiceStartUtc) },
                { label: 'Planned end', value: dt(po.plannedServiceEndUtc) },
                { label: 'Delivery location', value: d(po.deliveryLocation) },
                { label: 'Version', value: `v${po.currentVersionNumber}` },
                { label: 'Issued', value: dt(po.issuedAtUtc) },
                { label: 'Remarks', value: d(po.remarks) },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="mb-3 text-[15px] font-semibold">Value</h2>
            {po.costVisible ? (
              <dl className="space-y-2 text-body-s">
                {[
                  ['Subtotal', po.agreedSubtotal],
                  [`VAT${po.vatCode ? ` (${po.vatCode})` : ''}`, po.vatAmount],
                  ['Total', po.agreedTotalAmount],
                  ['Open commitment', po.openCommittedAmount],
                  ['Completed, not invoiced', po.completedUninvoicedAmount],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between gap-3">
                    <dt className="text-fg-muted">{String(k)}</dt>
                    <dd className="font-medium">{money(v)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <StatusMessage kind="denied" title="Buying costs are hidden for your account" />
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <div className="px-5 pt-3">
          <Tabs
            label="Purchase order sections"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'lines', label: 'Lines', count: po.lines.length },
              { value: 'responses', label: 'Vendor responses', count: po.vendorResponses?.length ?? 0 },
              { value: 'amendments', label: 'Amendments', count: po.amendments?.length ?? 0 },
              { value: 'fulfillments', label: 'Fulfillment', count: po.fulfillments?.length ?? 0 },
              { value: 'cost', label: 'Cost & variances' },
              { value: 'versions', label: 'Versions' },
              { value: 'history', label: 'History' },
            ]}
          />
        </div>
        <div className="p-5">
          {tab === 'lines' ? (
            <LinesTab po={po} can={can} onDialog={setDialog} />
          ) : tab === 'responses' ? (
            <ResponsesTab po={po} can={can} onDialog={setDialog} />
          ) : tab === 'amendments' ? (
            <AmendmentsTab po={po} can={can} onAction={setAction} onDialog={setDialog} />
          ) : tab === 'fulfillments' ? (
            <FulfillmentsTab po={po} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'cost' ? (
            <CostTab po={po} can={can} lineOptions={lineOptions} onAction={setAction} />
          ) : tab === 'versions' ? (
            <VersionsTab id={id} />
          ) : (
            <HistoryTab id={id} />
          )}
        </div>
      </Card>

      <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
      <Dialog
        open={!!dialog && dialog.kind !== 'delete-line'}
        onClose={() => setDialog(undefined)}
        size="lg"
        title={
          dialog?.kind === 'line'
            ? dialog.line
              ? editLineLabel(po.lines.indexOf(dialog.line) + 1, dialog.line.description)
              : 'Add line'
            : dialog?.kind === 'response'
              ? 'Record vendor response'
              : dialog?.kind === 'amendment'
                ? 'Draft amendment'
                : 'Vendor copy'
        }
      >
        {dialog?.kind === 'line' ? (
          <PoLineForm po={po} line={dialog.line} onDone={() => setDialog(undefined)} />
        ) : dialog?.kind === 'response' ? (
          <VendorResponseForm po={po} onDone={() => setDialog(undefined)} />
        ) : dialog?.kind === 'amendment' ? (
          <AmendmentForm po={po} onDone={() => setDialog(undefined)} />
        ) : dialog?.kind === 'preview' ? (
          <VendorPreview id={id} />
        ) : null}
      </Dialog>
      {dialog?.kind === 'delete-line' ? (
        <DeleteLineConfirm po={po} line={dialog.line} onDone={() => setDialog(undefined)} />
      ) : null}
    </div>
  );
}

type TabProps = { po: PurchaseOrder; can: Can };

function LinesTab({ po, can, onDialog }: TabProps & { onDialog: (d: Dialogs) => void }) {
  const editable = po.commercialStatus === 'Draft' && can('po_manage');
  const cols: Column<PurchaseOrderLine>[] = [
    {
      key: 'svc',
      header: 'Service',
      cell: (l) => (
        <div className="min-w-44">
          <p className="font-medium">{l.description}</p>
          <p className="text-caption text-fg-muted">
            {[
              l.serviceCode,
              statusLabel(l.rateSourceType),
              l.vendorAssignmentId ? 'From job assignment' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Ordered / accepted / fulfilled',
      align: 'right',
      cell: (l) => (
        <span className="whitespace-nowrap tabular-nums">
          {d(l.orderedQuantity)} / {d(l.acceptedQuantity)} / {d(l.fulfilledQuantity)} {l.unitOfMeasure}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Buying cost',
      align: 'right',
      hideOnMobile: true,
      cell: (l) =>
        l.costVisible ? (
          <div className="text-right">
            {money(l.agreedCommercialAmount)}
            <p className="text-caption text-fg-muted">{d(l.agreedUnitBuyingCost)} each</p>
          </div>
        ) : (
          <span className="text-fg-muted">Hidden</span>
        ),
    },
    {
      key: 'st',
      header: 'Status',
      cell: (l) => <Badge tone={poTone(l.lineStatus)}>{statusLabel(l.lineStatus)}</Badge>,
    },
    lineActionsColumn<PurchaseOrderLine>({
      n: (l) => po.lines.indexOf(l) + 1,
      name: (l) => l.description || l.serviceCode || 'line',
      edit: () => lineGate({ permitted: can('po_manage'), statusAllows: po.commercialStatus === 'Draft' }),
      remove: () => lineGate({ permitted: can('po_manage'), statusAllows: po.commercialStatus === 'Draft' }),
      onEdit: (l) => onDialog({ kind: 'line', line: l }),
      onRemove: (l) => onDialog({ kind: 'delete-line', line: l }),
    }),
  ];
  return (
    <Section
      title="Lines"
      action={
        editable ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() => onDialog({ kind: 'line' })}
          >
            Add line
          </Button>
        ) : null
      }
    >
      <DataTable
        caption="Purchase order lines"
        columns={cols}
        rows={po.lines}
        rowKey={(l) => l.id}
        emptyTitle="No lines"
      />
    </Section>
  );
}

function ResponsesTab({ po, can, onDialog }: TabProps & { onDialog: (d: Dialogs) => void }) {
  const q = usePoGet<Row[]>(poPath(po.id, '/vendor-responses'));
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'Date',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.responseDateUtc)}</span>,
    },
    { key: 'v', header: 'Version', cell: (r) => `v${d(r.issuedVersionNumber)}` },
    {
      key: 'type',
      header: 'Response',
      cell: (r) => <Badge tone={poTone(String(r.responseType))}>{statusLabel(d(r.responseType))}</Badge>,
    },
    { key: 'who', header: 'Contact', cell: (r) => d(r.namedContactName) },
    {
      key: 'qty',
      header: 'Accepted / rejected',
      align: 'right',
      cell: (r) => `${d(r.acceptedQuantityTotal)} / ${d(r.rejectedQuantityTotal)}`,
    },
    { key: 'rem', header: 'Remarks', hideOnMobile: true, cell: (r) => d(r.remarks ?? r.evidenceReference) },
  ];
  return (
    <Section
      title="Vendor responses"
      action={
        po.commercialStatus === 'Issued' && can('vendor_response') ? (
          <Button size="sm" variant="secondary" onClick={() => onDialog({ kind: 'response' })}>
            Record response
          </Button>
        ) : null
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Vendor responses"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No vendor response yet"
          />
        )}
      </Loadable>
    </Section>
  );
}

function AmendmentsTab({
  po,
  can,
  onAction,
  onDialog,
}: TabProps & { onAction: (a: ActionSpec) => void; onDialog: (d: Dialogs) => void }) {
  const q = usePoGet<Row[]>(poPath(po.id, '/amendments'));
  const step = (r: Row, label: string, sub: string, description?: string) =>
    onAction({
      title: `${label} amendment ${d(r.amendmentNumber)}`,
      description,
      schema: 'PurchaseOrderConcurrencyRequest',
      include: [],
      extra: { concurrencyStamp: r.concurrencyStamp, reason: null },
      path: poPath(po.id, `/amendments/${String(r.id)}/${sub}`),
      submitLabel: label,
      done: `Amendment ${d(r.amendmentNumber)}: ${label.toLowerCase()} done`,
    });
  const cols: Column<Row>[] = [
    { key: 'no', header: 'No.', cell: (r) => <DocRef>{`A${d(r.amendmentNumber)}`}</DocRef> },
    { key: 'type', header: 'Type', cell: (r) => statusLabel(d(r.amendmentType)) },
    { key: 'why', header: 'Reason', cell: (r) => d(r.reason) },
    {
      key: 'ver',
      header: 'Version',
      hideOnMobile: true,
      cell: (r) =>
        `v${d(r.baseVersionNumber)}${r.resultingVersionNumber ? ` → v${String(r.resultingVersionNumber)}` : ''}`,
    },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => <Badge tone={poTone(String(r.status))}>{statusLabel(d(r.status))}</Badge>,
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) => (
        <div className="flex justify-end gap-2">
          {r.status === 'Draft' && can('amendment_manage') ? (
            <DecisionButton
              kind="submit"
              record={`A${d(r.amendmentNumber)}`}
              onClick={() => step(r, 'Submit', 'submit')}
            />
          ) : null}
          {r.status === 'Submitted' && can('amendment_approve') ? (
            <DecisionButton
              kind="approve"
              record={`A${d(r.amendmentNumber)}`}
              onClick={() => step(r, 'Approve', 'approve', 'The person who requested it cannot approve it.')}
            />
          ) : null}
          {r.status === 'Approved' && can('amendment_approve') ? (
            <Button
              size="sm"
              onClick={() =>
                step(
                  r,
                  'Activate',
                  'activate',
                  'Creates a new PO version. The vendor may need to accept it again.',
                )
              }
            >
              Activate
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  return (
    <Section
      title="Amendments"
      action={
        po.commercialStatus === 'Issued' && can('amendment_manage') ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() => onDialog({ kind: 'amendment' })}
          >
            Draft amendment
          </Button>
        ) : null
      }
    >
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Amendments"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No amendments"
          />
        )}
      </Loadable>
    </Section>
  );
}

function FulfillmentsTab({
  po,
  can,
  lineOptions,
  onAction,
}: TabProps & { lineOptions: Option[]; onAction: (a: ActionSpec) => void }) {
  const q = usePoGet<Row[]>(poPath(po.id, '/fulfillments'));
  const accepted = ['Accepted', 'PartiallyAccepted'].includes(po.vendorResponseStatus);
  const canRecord = po.commercialStatus === 'Issued' && accepted && can('fulfillment_manage');
  const line = (lid: unknown) => po.lines.find((l) => l.id === lid);
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'Completed',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.completionDateUtc)}</span>,
    },
    {
      key: 'line',
      header: 'Line',
      cell: (r) => d(line(r.purchaseOrderLineId)?.description ?? r.purchaseOrderLineId),
    },
    {
      key: 'qty',
      header: 'Quantity',
      align: 'right',
      cell: (r) =>
        `${qty(r.completedQuantity, String(r.unitOfMeasure ?? ''))}${Number(r.reversedQuantity) ? ` (−${String(r.reversedQuantity)})` : ''}`,
    },
    {
      key: 'ev',
      header: 'Evidence',
      hideOnMobile: true,
      cell: (r) => `${d(r.evidenceType)} · ${d(r.evidenceReference)}`,
    },
    {
      key: 'cost',
      header: 'Verified cost',
      align: 'right',
      hideOnMobile: true,
      cell: (r) => money(r.verifiedActualCostAmount),
    },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => (
        <Badge tone={poTone(String(r.verificationStatus))}>{statusLabel(d(r.verificationStatus))}</Badge>
      ),
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) => (
        <div className="flex justify-end gap-2">
          {r.verificationStatus === 'Pending' && can('fulfillment_verify') ? (
            <DecisionButton
              kind="verify"
              onClick={() =>
                onAction({
                  title: 'Verify fulfillment',
                  description:
                    'Untick “Approve” to reject the fulfillment. A cost different from the agreed cost opens a variance.',
                  schema: 'VerifyPoFulfillmentRequest',
                  include: [...(can('cost_verify') ? ['verifiedActualCostAmount'] : []), 'approve', 'reason'],
                  extra: {
                    concurrencyStamp: r.concurrencyStamp,
                    ...(can('cost_verify') ? {} : { verifiedActualCostAmount: null }),
                  },
                  initial: {
                    approve: true,
                    verifiedActualCostAmount: r.submittedActualCostAmount ?? r.expectedCostAmount,
                  },
                  path: poPath(po.id, `/fulfillments/${String(r.id)}/verify`),
                  submitLabel: 'Save verification',
                  done: 'Fulfillment verification saved',
                })
              }
            />
          ) : null}
          {can('fulfillment_manage') ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                onAction({
                  title: 'Correct fulfillment',
                  description:
                    'Enter the change in quantity (negative to reduce). The original record is kept.',
                  schema: 'CorrectPoFulfillmentRequest',
                  include: ['quantityDelta', 'reason'],
                  extra: { concurrencyStamp: r.concurrencyStamp, idempotencyKey: newIdempotencyKey() },
                  path: poPath(po.id, `/fulfillments/${String(r.id)}/correct`),
                  submitLabel: 'Save correction',
                  done: 'Correction recorded',
                })
              }
            >
              Correct
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  return (
    <Section
      title="Vendor fulfillment"
      action={
        canRecord ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() =>
              onAction({
                title: 'Record vendor fulfillment',
                description:
                  'Only accepted quantity can be fulfilled. Goods received notes (GRN) need the warehouse module, which is not active yet.',
                schema: 'RecordPoFulfillmentRequest',
                include: [
                  'purchaseOrderLineId',
                  'completedQuantity',
                  'completionDateUtc',
                  'evidenceType',
                  'evidenceReference',
                  ...(po.costVisible ? ['submittedActualCostAmount'] : []),
                  ...(can('fulfillment_verify') ? ['verifyImmediately'] : []),
                  'reason',
                ],
                required: ['purchaseOrderLineId', 'completedQuantity', 'evidenceType', 'evidenceReference'],
                extra: {
                  concurrencyStamp: po.concurrencyStamp,
                  idempotencyKey: newIdempotencyKey(),
                  operationalEvidenceJson: null,
                  costCurrency: po.costVisible ? po.currency : null,
                  ...(po.costVisible ? {} : { submittedActualCostAmount: null }),
                  ...(can('fulfillment_verify') ? {} : { verifyImmediately: false }),
                },
                options: { purchaseOrderLineId: lineOptions },
                path: poPath(po.id, '/fulfillments'),
                submitLabel: 'Record fulfillment',
                done: 'Fulfillment recorded',
                check: (b) =>
                  String(b.evidenceType ?? '')
                    .trim()
                    .toUpperCase() === 'GRN'
                    ? 'GRN evidence needs the warehouse module, which is not active yet'
                    : undefined,
              })
            }
          >
            Record fulfillment
          </Button>
        ) : null
      }
    >
      {po.commercialStatus === 'Issued' && !accepted ? (
        <StatusMessage kind="empty" title="Fulfillment opens once the vendor accepts this version." />
      ) : null}
      <Loadable q={q}>
        {(rows) => (
          <DataTable
            caption="Fulfillments"
            columns={cols}
            rows={rows}
            rowKey={(r) => String(r.id)}
            emptyTitle="No fulfillment recorded"
          />
        )}
      </Loadable>
    </Section>
  );
}

function CostTab({
  po,
  can,
  lineOptions,
  onAction,
}: TabProps & { lineOptions: Option[]; onAction: (a: ActionSpec) => void }) {
  const canCost = can('buying_price_view');
  const cost = usePoGet<PoCostStatus>(poPath(po.id, '/cost-status'), canCost);
  const variances = usePoGet<Row[]>(`${POS}/variances?poId=${encodeURIComponent(po.id)}`);
  const fulfillmentOptions: Option[] = (po.fulfillments ?? []).map((f) => ({
    value: String(f.id),
    label: `${dt(f.completionDateUtc)} · ${d(f.completedQuantity)} ${d(f.unitOfMeasure)}`,
  }));
  return (
    <div className="space-y-6">
      <Section title="Cost status">
        {!canCost ? (
          <StatusMessage kind="denied" title="Buying costs are hidden for your account" />
        ) : (
          <Loadable q={cost}>
            {(c) => (
              <div className="space-y-3">
                <dl className="grid gap-3 text-body-s sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ['Original PO amount', c.originalPoAmount],
                    ['Current agreed amount', c.currentAgreedPoAmount],
                    ['Accepted commitment', c.acceptedCommitmentAmount],
                    ['Open unfulfilled commitment', c.openUnfulfilledCommitmentAmount],
                    ['Verified completed cost', c.verifiedCompletedCostAmount],
                    ['Completed, not invoiced', c.completedUninvoicedAmount],
                    ['In invoice matching', c.matchingPreparationAmount],
                    ['Variance under review', c.varianceUnderReviewAmount],
                    ['Cancelled', c.cancelledAmount],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="rounded-md border border-border-subtle p-3">
                      <dt className="text-caption text-fg-muted">{String(k)}</dt>
                      <dd className="mt-1 font-semibold">{money(v)}</dd>
                    </div>
                  ))}
                </dl>
                <StatusMessage
                  kind="empty"
                  title="Payables and payments"
                  description={c.availabilityMessage}
                />
              </div>
            )}
          </Loadable>
        )}
      </Section>
      <Section
        title="Variance cases"
        action={
          can('fulfillment_manage') ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus aria-hidden="true" />}
              onClick={() =>
                onAction({
                  title: 'Open variance case',
                  description:
                    'The server measures the variance as the proposed amount minus the current PO total.',
                  schema: 'CreateVarianceCaseRequest',
                  include: [
                    'purchaseOrderLineId',
                    'fulfillmentId',
                    'varianceType',
                    'proposedAmount',
                    'reason',
                    'evidenceReference',
                  ],
                  required: ['varianceType', 'proposedAmount', 'reason'],
                  extra: { purchaseOrderId: po.id, matchingPreparationId: null },
                  initial: { varianceType: 'RateVariance' },
                  options: { purchaseOrderLineId: lineOptions, fulfillmentId: fulfillmentOptions },
                  path: `${POS}/variances`,
                  submitLabel: 'Open case',
                  done: 'Variance case opened',
                })
              }
            >
              Open variance case
            </Button>
          ) : null
        }
      >
        <Loadable q={variances}>
          {(rows) => <VarianceTable rows={rows} can={can} onAction={onAction} />}
        </Loadable>
      </Section>
    </div>
  );
}

/** Variance cases (ProcurementModels.cs ProcurementVarianceCase); review needs variance_approve. */
export function VarianceTable({
  rows,
  can,
  onAction,
  showPo,
}: {
  rows: Row[];
  can: Can;
  onAction: (a: ActionSpec) => void;
  showPo?: boolean;
}) {
  const review = (r: Row, approve: boolean) =>
    onAction({
      title: `${approve ? 'Approve' : 'Reject'} variance`,
      schema: 'ReviewVarianceCaseRequest',
      include: ['reviewNotes'],
      required: approve ? [] : ['reviewNotes'],
      extra: { concurrencyStamp: r.concurrencyStamp, approve },
      path: `${POS}/variances/${String(r.id)}/review`,
      submitLabel: approve ? 'Approve variance' : 'Reject variance',
      done: `Variance ${approve ? 'approved' : 'rejected'}`,
    });
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'Opened',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.createdAtUtc)}</span>,
    },
    ...(showPo
      ? [
          {
            key: 'po',
            header: 'Purchase order',
            cell: (r: Row) => (
              <Link
                to="/ops/purchase-orders/$poId"
                params={{ poId: String(r.purchaseOrderId) }}
                className="text-brand underline"
              >
                Open PO
              </Link>
            ),
          } satisfies Column<Row>,
        ]
      : []),
    { key: 'type', header: 'Type', cell: (r) => statusLabel(d(r.varianceType)) },
    {
      key: 'amt',
      header: 'Agreed → proposed',
      align: 'right',
      cell: (r) => (
        <span className="whitespace-nowrap">
          {money(r.agreedAmount)} → {money(r.proposedAmount)}
        </span>
      ),
    },
    { key: 'var', header: 'Variance', align: 'right', cell: (r) => money(r.varianceAmount) },
    { key: 'why', header: 'Reason', hideOnMobile: true, cell: (r) => d(r.reason) },
    {
      key: 'st',
      header: 'Status',
      cell: (r) => <Badge tone={poTone(String(r.status))}>{statusLabel(d(r.status))}</Badge>,
    },
    {
      key: 'act',
      header: <span className="sr-only">Actions</span>,
      cell: (r) =>
        r.status === 'PendingReview' && can('variance_approve') ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => review(r, true)}>
              Approve
            </Button>
            <Button size="sm" variant="secondary" onClick={() => review(r, false)}>
              Reject
            </Button>
          </div>
        ) : null,
    },
  ];
  return (
    <DataTable
      caption="Variance cases"
      columns={cols}
      rows={rows}
      rowKey={(r) => String(r.id)}
      emptyTitle="No variance cases"
    />
  );
}

function VersionsTab({ id }: { id: string }) {
  const q = usePoGet<Row[]>(poPath(id, '/versions'));
  const cols: Column<Row>[] = [
    { key: 'v', header: 'Version', cell: (r) => <DocRef>{`v${d(r.versionNumber)}`}</DocRef> },
    {
      key: 'at',
      header: 'Created',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.createdAtUtc)}</span>,
    },
    {
      key: 'fp',
      header: 'Content fingerprint',
      hideOnMobile: true,
      cell: (r) => <span className="font-mono text-caption">{d(r.contentFingerprint).slice(0, 16)}</span>,
    },
  ];
  return (
    <Loadable q={q}>
      {(rows) => (
        <DataTable
          caption="Versions"
          columns={cols}
          rows={rows}
          rowKey={(r) => String(r.id)}
          emptyTitle="No issued versions yet"
        />
      )}
    </Loadable>
  );
}

function HistoryTab({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const q = usePoGet<Omit<Paged<Row>, 'page' | 'pageSize'>>(poPath(id, `/history?page=${page}&pageSize=20`));
  const cols: Column<Row>[] = [
    {
      key: 'at',
      header: 'When',
      cell: (r) => <span className="whitespace-nowrap">{dt(r.createdAtUtc)}</span>,
    },
    { key: 'ev', header: 'Event', cell: (r) => <DocRef>{d(r.eventType)}</DocRef> },
    { key: 'act', header: 'Action', cell: (r) => d(r.action) },
    { key: 'why', header: 'Reason', cell: (r) => d(r.reason), hideOnMobile: true },
  ];
  return (
    <Loadable q={q}>
      {(p) => (
        <DataTable
          caption="Purchase order history"
          columns={cols}
          rows={p.items}
          rowKey={(r) => String(r.id)}
          emptyTitle="No history yet"
          footer={<Pagination page={page} pageSize={20} total={p.totalCount} onPageChange={setPage} />}
        />
      )}
    </Loadable>
  );
}

/** VendorSafePurchaseOrderPreviewDto (ProcurementDtos.cs L138): what the vendor sees for the issued version. */
function VendorPreview({ id }: { id: string }) {
  const q = usePoGet<Row & { lines: Row[] }>(poPath(id, '/vendor-preview'));
  return (
    <Loadable q={q}>
      {(p) => (
        <div className="space-y-4 text-body-s">
          <DescriptionList
            columns={2}
            items={[
              { label: 'From', value: d(p.companyName) },
              { label: 'To', value: `${d(p.vendorCode)} · ${d(p.vendorName)}` },
              { label: 'PO', value: `${d(p.poNumber)} v${d(p.issuedVersionNumber)}` },
              { label: 'Date', value: typeof p.poDate === 'string' ? formatDate(p.poDate) : '—' },
              { label: 'Delivery', value: d(p.deliveryLocation) },
              { label: 'Total', value: money(p.agreedTotalAmount) },
            ]}
          />
          <DataTable
            caption="Vendor copy lines"
            columns={[
              { key: 'desc', header: 'Description', cell: (l: Row) => d(l.description) },
              {
                key: 'qty',
                header: 'Quantity',
                align: 'right',
                cell: (l: Row) => qty(l.orderedQuantity, String(l.unitOfMeasure)),
              },
              {
                key: 'rate',
                header: 'Rate',
                align: 'right',
                cell: (l: Row) => money(l.agreedUnitBuyingCost),
              },
              {
                key: 'amt',
                header: 'Amount',
                align: 'right',
                cell: (l: Row) => money(l.agreedCommercialAmount),
              },
            ]}
            rows={p.lines}
            rowKey={(l) => String(l.lineLineageId)}
            emptyTitle="No lines"
          />
        </div>
      )}
    </Loadable>
  );
}
