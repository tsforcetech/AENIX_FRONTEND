import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DecisionButton } from '@/shared/ui/DecisionButton';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import {
  LineGrid,
  LookupPick,
  checkLines,
  toLines,
  useNames,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import {
  blankMeasures,
  lineProblems,
  measureCols,
  measureExtras,
  originCols,
  useCountryOptions,
} from './line-extras';
import {
  DocFrame,
  Panel,
  QueryActionDialog,
  RowsTable,
  StatusBadge,
  col,
  useCan,
  useDoc,
  type QueryAction,
} from './WhCommon';
import {
  CheckRow,
  DocDialog,
  NewProductButton,
  conditionOptions,
  skuOptions,
  useUomOptions,
  withSkuDefaults,
} from './WhForms';
import { ImportDialog } from './ImportDialog';
import { OutputDialog, OutputsPanel, VendorViewDialog } from './GapWhViews';
import {
  CUSTOMER,
  OPERATOR_TYPES,
  SELECTION,
  VENDOR,
  WAREHOUSE,
  WH,
  isoOrNull,
  qty,
  useLocations,
  useProducts,
  useWhGet,
  useWhWrite,
  whPath,
  type Detail,
} from './wh-api';
import { PrintExportActions } from '@/features/documents/PrintButton';
import { categoryOptions, useDiscrepancyCategories } from './delta-api';

/** BE-181: packing lists the renderer builds from a dispatch or release order (no internal costs). */
const PACKING_LISTS = [
  { code: 'EXPORT_PACKING_LIST', label: 'Export packing list' },
  { code: 'PACKING_LIST', label: 'Packing list' },
];

const num = (r: GridValue, k: string) => Number(r[k] || 0);

/** POST /outbound-requests — the customer's request to release goods from stock. */
export function OutboundForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const can = useCan();
  const uoms = useUomOptions();
  const [h, setH] = useState({
    customerId: '',
    warehouseId: '',
    requestNumber: '',
    requestedReleaseDateUtc: '',
    requestedDeliveryDateUtc: '',
    destinationAddress: '',
    recipientName: '',
    recipientPhone: '',
    deliveryInstructions: '',
    customerExternalRef: '',
  });
  const [submitNow, setSubmitNow] = useState(true);
  const [approveNow, setApproveNow] = useState(false);
  const products = useProducts(h.customerId);
  const blank: GridValue = {
    customerSku: '',
    requestedQuantity: '',
    sourceUomCode: '',
    batchPreference: '',
    expiryRequirementDate: '',
    productionDateFrom: '',
    productionDateTo: '',
    originCountryCode: '',
    hsCode: '',
    palletReference: '',
    remarks: '',
    ...blankMeasures,
  };
  const [measures, setMeasures] = useState(false);
  const countries = useCountryOptions();
  const [rows, setRows] = useState<GridValue[]>([blank]);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    {
      key: 'customerSku',
      label: 'SKU',
      kind: 'pick',
      options: skuOptions(products.data),
      required: true,
      width: '28%',
    },
    { key: 'requestedQuantity', label: 'Quantity', kind: 'number', required: true },
    { key: 'sourceUomCode', label: 'Unit', kind: 'pick', options: uoms, required: true },
    { key: 'batchPreference', label: 'Batch wanted' },
    { key: 'expiryRequirementDate', label: 'Expiry not before', kind: 'date' },
    { key: 'productionDateFrom', label: 'Produced from', kind: 'date' },
    { key: 'productionDateTo', label: 'Produced to', kind: 'date' },
    ...originCols(countries),
    { key: 'palletReference', label: 'Pallet', minWidth: '7rem' },
    { key: 'remarks', label: 'Remarks' },
    ...(measures ? measureCols : []),
  ];
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open={open}
      onClose={onClose}
      title="New outbound request"
      description="Goods the customer wants released. Stock is reserved after approval."
      submitLabel="Save request"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (!h.customerId || !h.warehouseId) return setProblem('Choose the customer and the warehouse.');
        const errs = lineProblems(
          rows,
          checkLines(rows, cols, ['requestedQuantity']),
          { from: 'productionDateFrom', to: 'productionDateTo' },
          measures,
        );
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${WH}/outbound-requests`,
            body: {
              customerId: h.customerId,
              warehouseId: h.warehouseId,
              requestNumber: h.requestNumber.trim() || null,
              requestedReleaseDateUtc: isoOrNull(h.requestedReleaseDateUtc),
              requestedDeliveryDateUtc: isoOrNull(h.requestedDeliveryDateUtc),
              destinationAddress: h.destinationAddress.trim() || null,
              recipientName: h.recipientName.trim() || null,
              recipientPhone: h.recipientPhone.trim() || null,
              deliveryInstructions: h.deliveryInstructions.trim() || null,
              customerExternalRef: h.customerExternalRef.trim() || null,
              submitImmediately: submitNow || approveNow,
              approveImmediately: approveNow,
              idempotencyKey: key,
              lines: toLines(rows, cols).map((l, i) => ({
                ...l,
                ...(measures ? measureExtras(rows[i] ?? {}) : {}),
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Outbound request saved' });
              onClose();
              if (dd?.header?.id)
                void navigate({ to: '/ops/warehouse/outbound/$id', params: { id: dd.header.id } });
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <LookupPick
          label="Customer (stock owner)"
          spec={CUSTOMER}
          required
          value={h.customerId}
          onChange={set('customerId')}
        />
        <LookupPick
          label="Warehouse"
          spec={WAREHOUSE}
          required
          value={h.warehouseId}
          onChange={set('warehouseId')}
        />
        <AutoNumberField label="Request number" />
        <TextField
          label="Release on"
          type="datetime-local"
          value={h.requestedReleaseDateUtc}
          onChange={(e) => set('requestedReleaseDateUtc')(e.target.value)}
        />
        <TextField
          label="Deliver by"
          type="datetime-local"
          value={h.requestedDeliveryDateUtc}
          onChange={(e) => set('requestedDeliveryDateUtc')(e.target.value)}
        />
        <TextField
          label="Customer reference"
          value={h.customerExternalRef}
          onChange={(e) => set('customerExternalRef')(e.target.value)}
        />
        <TextField
          label="Recipient"
          value={h.recipientName}
          onChange={(e) => set('recipientName')(e.target.value)}
        />
        <TextField
          label="Recipient phone"
          value={h.recipientPhone}
          onChange={(e) => set('recipientPhone')(e.target.value)}
        />
        <TextField
          label="Destination address"
          value={h.destinationAddress}
          onChange={(e) => set('destinationAddress')(e.target.value)}
        />
        <div className="sm:col-span-3">
          <TextareaField
            label="Delivery instructions"
            rows={1}
            value={h.deliveryInstructions}
            onChange={(e) => set('deliveryInstructions')(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-body font-semibold">Goods to release</h3>
          <NewProductButton customerId={h.customerId} />
        </div>
        <LineGrid
          caption="Goods to release"
          cols={cols}
          rows={rows}
          blank={blank}
          errors={errors}
          onChange={(r) => setRows(withSkuDefaults(r, products.data, 'sourceUomCode'))}
        />
        {CheckRow(
          'Record weights and CBM',
          measures,
          setMeasures,
          'Otherwise the server works them out from the item’s pack levels.',
        )}
      </div>
      <div className="flex flex-wrap gap-6">
        {CheckRow('Submit now', submitNow, setSubmitNow, 'Sends it for approval.')}
        {can('outbound_approve')
          ? CheckRow('Approve now', approveNow, setApproveNow, 'Approves the full quantities.')
          : null}
      </div>
    </DocDialog>
  );
}

/** OP010.06–.08 outbound request — submit, approve, reserve, release order, cancel, reconciliation. */
export function OutboundRequestPage() {
  const { id, q } = useDoc<Detail>('outbound-requests');
  const can = useCan();
  const outCats = categoryOptions(
    useDiscrepancyCategories(can('discrepancy_manage')).data?.outboundCategories,
  );
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const write = useWhWrite();
  const [qa, setQa] = useState<QueryAction>();
  const [action, setAction] = useState<ActionSpec>();
  const [dialog, setDialog] = useState<'approve' | 'reserve' | 'release'>();
  return (
    <DocFrame q={q} what="Outbound request">
      {(o) => {
        const h = o.header;
        const st = String(h.approvalStatus);
        const ended = st === 'Cancelled' || st === 'CancelledRemainder';
        const approved = st === 'Approved' || st === 'PartiallyApproved';
        const active = (o.reservations ?? []).filter((r) =>
          ['Active', 'PartiallyConsumed'].includes(String(r.status)),
        );
        return (
          <>
            <PageHeader
              title={`Outbound ${d(h.requestNumber)}`}
              description={`${customers[String(h.customerId)] ?? 'Customer'} · ${warehouses[String(h.warehouseId)] ?? 'warehouse'}`}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.requestNumber ?? 'Outbound') },
              ]}
              meta={
                <div className="flex flex-wrap gap-2">
                  <StatusBadge s={st} />
                  <StatusBadge s={h.reservationStatus} label="Stock" />
                  <StatusBadge s={h.dispatchStatus} label="Dispatch" />
                  <StatusBadge s={h.deliveryStatus} label="Delivery" />
                </div>
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.requestNumber ?? 'Outbound')} />
                  {st === 'Draft' && can('outbound_manage') ? (
                    <Button
                      onClick={() =>
                        setQa({
                          title: 'Submit for approval',
                          description: 'The request goes to someone with approval rights.',
                          path: whPath('outbound-requests', id, '/submit'),
                          query: { concurrencyStamp: h.concurrencyStamp },
                          confirmLabel: 'Submit',
                          done: 'Request submitted',
                        })
                      }
                    >
                      Submit
                    </Button>
                  ) : null}
                  {['Draft', 'Submitted', 'PartiallyApproved'].includes(st) && can('outbound_approve') ? (
                    <Button onClick={() => setDialog('approve')}>Approve</Button>
                  ) : null}
                  {approved && h.reservationStatus !== 'Reserved' && can('reserve') ? (
                    <Button onClick={() => setDialog('reserve')}>Reserve stock</Button>
                  ) : null}
                  {active.length && can('release_manage') ? (
                    <Button variant="secondary" onClick={() => setDialog('release')}>
                      Create release order
                    </Button>
                  ) : null}
                  {!ended && can('discrepancy_manage') ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setAction({
                          title: 'Record a delivery discrepancy',
                          schema: 'RecordOutboundDiscrepancyRequest',
                          include: [
                            'category',
                            'expectedQuantity',
                            'actualQuantity',
                            'uomCode',
                            'evidenceReference',
                          ],
                          required: ['category', 'expectedQuantity', 'actualQuantity', 'uomCode'],
                          // BE-047: categories come from the server (GET /discrepancy-categories).
                          options: outCats.length ? { category: outCats } : undefined,
                          lookups: { uomCode: { resource: 'uoms', value: 'code' } },
                          extra: { outboundRequestId: id },
                          path: `${WH}/outbound-discrepancies`,
                          submitLabel: 'Record',
                          done: 'Discrepancy recorded',
                        })
                      }
                    >
                      Discrepancy
                    </Button>
                  ) : null}
                  {!ended && can('outbound_manage') ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setQa({
                          title: 'Cancel outbound request',
                          description:
                            'Releases every reservation. Goods already dispatched stay dispatched.',
                          path: whPath('outbound-requests', id, '/cancel'),
                          query: { concurrencyStamp: h.concurrencyStamp },
                          reason: true,
                          danger: true,
                          confirmLabel: 'Cancel request',
                          done: 'Request cancelled',
                        })
                      }
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              }
            />
            {o.hasInsufficientStockWarning || o.availabilityWarnings?.length ? (
              <div
                role="status"
                className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s"
              >
                <p className="font-medium">Not enough free stock for every line.</p>
                <ul className="mt-1 list-disc pl-5">
                  {(o.availabilityWarnings ?? []).map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Requested', value: dt(h.requestDateUtc) },
                  { label: 'Release on', value: dt(h.requestedReleaseDateUtc) },
                  { label: 'Deliver by', value: dt(h.requestedDeliveryDateUtc) },
                  {
                    label: 'Recipient',
                    value: `${d(h.recipientName)} ${h.recipientPhone ? `· ${String(h.recipientPhone)}` : ''}`,
                  },
                  { label: 'Destination', value: d(h.destinationAddress) },
                  { label: 'Customer reference', value: d(h.customerExternalRef) },
                  { label: 'Instructions', value: d(h.deliveryInstructions) },
                  { label: 'Approved', value: h.approvedAtUtc ? dt(h.approvedAtUtc) : '—' },
                ]}
              />
            </Panel>
            <Panel title="Goods requested">
              <RowsTable
                caption="Outbound lines"
                rows={o.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('sku', 'SKU', (r) => (
                    <div>
                      <span className="font-medium">{d(r.customerSku)}</span>
                      <span className="block text-caption text-fg-muted">{d(r.descriptionSnapshot)}</span>
                    </div>
                  )),
                  col('q', 'Requested', (r) => `${qty(r.requestedQuantity)} ${d(r.sourceUomCode)}`),
                  col('a', 'Approved', (r) => `${qty(r.approvedQuantity)} ${d(r.sourceUomCode)}`),
                  col(
                    'b',
                    'Batch / expiry',
                    (r) => `${d(r.batchPreference)} · ${d(r.expiryRequirementDate)}`,
                    false,
                  ),
                  col(
                    'pd',
                    'Produced',
                    (r) =>
                      r.productionDateFrom || r.productionDateTo
                        ? `${d(r.productionDateFrom)} – ${d(r.productionDateTo)}`
                        : d(r.productionDatePreference),
                    false,
                  ),
                  col(
                    'or',
                    'Origin · HS · pallet',
                    (r) =>
                      [r.originCountryCode, r.hsCode, r.palletReference].filter(Boolean).join(' · ') || '—',
                    false,
                  ),
                ]}
              />
            </Panel>
            <Panel title="Reserved stock">
              <RowsTable
                caption="Reservations"
                empty="Nothing reserved yet"
                rows={o.reservations ?? []}
                columns={[
                  col('n', 'Reservation', (r) => d(r.reservationNumber)),
                  col('sku', 'SKU', (r) =>
                    d(o.lines.find((l) => l.id === r.outboundRequestLineId)?.customerSku),
                  ),
                  col('q', 'Reserved', (r) => `${qty(r.reservedQuantity)} ${d(r.baseUomCode)}`),
                  col('u', 'Still held', (r) => qty(r.activeUnconsumedQuantity)),
                  col('b', 'Batch / expiry', (r) => `${d(r.batchLot)} · ${d(r.expiryDate)}`, false),
                  col('s', 'Status', (r) => <StatusBadge s={r.status} />),
                  col('x', '', (r) =>
                    ['Active', 'PartiallyConsumed'].includes(String(r.status)) && can('reserve') ? (
                      <DecisionButton
                        kind="release"
                        record={d(r.reservationNumber)}
                        onClick={() =>
                          setAction({
                            title: `Release reservation ${d(r.reservationNumber)}`,
                            description: 'Returns the held quantity to free stock.',
                            schema: 'ReleaseReservationRequest',
                            include: ['quantityToRelease', 'reason'],
                            required: ['quantityToRelease', 'reason'],
                            initial: { quantityToRelease: r.activeUnconsumedQuantity },
                            extra: {
                              concurrencyStamp: r.concurrencyStamp,
                              idempotencyKey: newIdempotencyKey(),
                            },
                            path: whPath('reservations', String(r.id), '/release'),
                            submitLabel: 'Release',
                            done: 'Reservation released',
                          })
                        }
                      />
                    ) : null,
                  ),
                ]}
              />
            </Panel>
            {can('reconcile') ? <OutboundReconciliation id={id} /> : null}
            {dialog === 'approve' ? <ApproveDialog o={o} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'reserve' ? <ReserveDialog o={o} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'release' ? <ReleaseOrderDialog o={o} onClose={() => setDialog(undefined)} /> : null}
            <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </DocFrame>
  );
}

function OutboundReconciliation({ id }: { id: string }) {
  const q = useWhGet<Row & { lines: Row[] }>(whPath('outbound-requests', id, '/reconciliation'));
  return (
    <Panel title="Request to delivery">
      {q.error ? <ErrorNote error={q.error} /> : null}
      <RowsTable
        caption="Outbound reconciliation"
        rows={q.data?.lines ?? []}
        columns={[
          col('sku', 'SKU', (r) => d(r.customerSku)),
          col('a', 'Approved', (r) => qty(r.approvedBaseQty)),
          col('r', 'Reserved', (r) => qty(r.reservedBaseQty), false),
          col('p', 'Picked · packed', (r) => `${qty(r.pickedBaseQty)} · ${qty(r.packedBaseQty)}`, false),
          col('d', 'Dispatched', (r) => qty(r.dispatchedBaseQty)),
          col('v', 'Delivered', (r) => qty(r.verifiedDeliveredBaseQty)),
          col(
            'x',
            'Returned · lost',
            (r) => `${qty(r.physicallyReturnedBaseQty)} · ${qty(r.confirmedTransitLossBaseQty)}`,
            false,
          ),
          col('o', 'Outstanding', (r) => qty(r.outstandingRequestBaseQty)),
        ]}
      />
    </Panel>
  );
}

function ApproveDialog({ o, onClose }: { o: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const [rows, setRows] = useState<GridValue[]>(() =>
    o.lines.map((l) => ({
      outboundRequestLineId: String(l.id),
      sku: String(l.customerSku),
      requested: `${qty(l.requestedQuantity)} ${d(l.sourceUomCode)}`,
      max: String(l.requestedQuantity),
      approvedQuantity: String(l.requestedQuantity),
    })),
  );
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState<Record<number, string>>();
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'requested', label: 'Requested', readOnly: true },
    { key: 'approvedQuantity', label: 'Approve', kind: 'number', required: true },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Approve outbound request"
      description="Approve all or part of each line. Approving less than requested makes it partially approved."
      submitLabel="Approve"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols);
        rows.forEach((r, i) => {
          if (!errs[i] && (num(r, 'approvedQuantity') < 0 || num(r, 'approvedQuantity') > num(r, 'max')))
            errs[i] = 'Approve between zero and the requested quantity.';
        });
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: whPath('outbound-requests', o.header.id, '/approve'),
            body: {
              concurrencyStamp: o.header.concurrencyStamp,
              remarks: remarks.trim() || null,
              lines: rows.map((r) => ({
                outboundRequestLineId: r.outboundRequestLineId,
                approvedQuantity: num(r, 'approvedQuantity'),
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Request approved' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid caption="Approval" cols={cols} rows={rows} fixed errors={errors} onChange={setRows} />
      <TextareaField label="Remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
    </DocDialog>
  );
}

/** POST /outbound-requests/{id}/reserve — FEFO/FIFO picks the stock; Explicit lets the user choose. */
function ReserveDialog({ o, onClose }: { o: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const [rows, setRows] = useState<GridValue[]>(() =>
    o.lines
      .filter((l) => Number(l.approvedQuantity) > 0)
      .map((l) => {
        const held = (o.reservations ?? [])
          .filter(
            (r) =>
              r.outboundRequestLineId === l.id &&
              ['Active', 'PartiallyConsumed', 'Consumed'].includes(String(r.status)),
          )
          .reduce((s, r) => s + Number(r.reservedQuantity ?? 0), 0);
        const left = Math.max(Number(l.baseApprovedQuantity ?? l.approvedQuantity) - held, 0);
        return {
          outboundRequestLineId: String(l.id),
          sku: String(l.customerSku),
          left: `${qty(left)} ${d(l.baseUomCode)}`,
          quantityToReserve: String(left),
          selectionStrategy: 'FEFO',
          batchLot: String(l.batchPreference ?? ''),
        };
      }),
  );
  const [partial, setPartial] = useState(true);
  const [expires, setExpires] = useState('');
  const [errors, setErrors] = useState<Record<number, string>>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'left', label: 'Still to reserve', readOnly: true },
    { key: 'quantityToReserve', label: 'Reserve', kind: 'number', required: true },
    {
      key: 'selectionStrategy',
      label: 'Pick stock by',
      kind: 'pick',
      options: SELECTION.filter((s) => s !== 'Explicit').map((s) => ({
        value: s,
        label: s === 'FEFO' ? 'Earliest expiry first' : 'Oldest first',
      })),
      required: true,
    },
    { key: 'batchLot', label: 'Batch (optional)' },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Reserve stock"
      description="Holds free stock for this request so nobody else can release it."
      submitLabel="Reserve"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols, ['quantityToReserve']);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: whPath('outbound-requests', o.header.id, '/reserve'),
            body: {
              concurrencyStamp: o.header.concurrencyStamp,
              allowPartialReservation: partial,
              expiresAtUtc: isoOrNull(expires),
              idempotencyKey: key,
              lines: rows.map((r) => ({
                outboundRequestLineId: r.outboundRequestLineId,
                quantityToReserve: num(r, 'quantityToReserve'),
                selectionStrategy: r.selectionStrategy,
                batchLot: r.batchLot || null,
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Stock reserved' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid caption="Reserve" cols={cols} rows={rows} errors={errors} onChange={setRows} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Hold until"
          type="datetime-local"
          value={expires}
          onChange={(e) => setExpires(e.target.value)}
          hint="Blank = no expiry."
        />
        {CheckRow(
          'Reserve what is available',
          partial,
          setPartial,
          'Untick to refuse the whole reservation if any line is short.',
        )}
      </div>
    </DocDialog>
  );
}

/** POST /release-orders from active reservations. */
function ReleaseOrderDialog({ o, onClose }: { o: Detail; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const h = o.header;
  const [rows, setRows] = useState<GridValue[]>(() =>
    (o.reservations ?? [])
      .filter(
        (r) =>
          ['Active', 'PartiallyConsumed'].includes(String(r.status)) &&
          Number(r.activeUnconsumedQuantity) > 0,
      )
      .map((r) => ({
        reservationId: String(r.id),
        sku: `${d(o.lines.find((l) => l.id === r.outboundRequestLineId)?.customerSku)} ${r.batchLot ? `· ${String(r.batchLot)}` : ''}`,
        held: `${qty(r.activeUnconsumedQuantity)} ${d(r.baseUomCode)}`,
        approvedReleaseQuantity: String(r.activeUnconsumedQuantity),
      })),
  );
  const [f, setF] = useState({
    operatorType: 'Internal',
    operatorVendorId: '',
    deliveryDestination: String(h.destinationAddress ?? ''),
    recipientName: String(h.recipientName ?? ''),
    deliveryInstructions: String(h.deliveryInstructions ?? ''),
    plannedReleaseDateUtc: '',
  });
  const [issue, setIssue] = useState(true);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'held', label: 'Reserved', readOnly: true },
    { key: 'approvedReleaseQuantity', label: 'Release', kind: 'number', required: true },
  ];
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Create release order"
      description="The instruction to the warehouse floor (or the warehouse vendor) to pick, pack and dispatch."
      submitLabel={issue ? 'Create and issue' : 'Create draft'}
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (f.operatorType === 'Vendor' && !f.operatorVendorId)
          return setProblem('Choose the warehouse vendor.');
        const errs = checkLines(rows, cols, ['approvedReleaseQuantity']);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${WH}/release-orders`,
            body: {
              outboundRequestId: h.id,
              operatorType: f.operatorType,
              operatorVendorId: f.operatorType === 'Vendor' ? f.operatorVendorId : null,
              deliveryDestination: f.deliveryDestination.trim() || null,
              recipientName: f.recipientName.trim() || null,
              deliveryInstructions: f.deliveryInstructions.trim() || null,
              plannedReleaseDateUtc: isoOrNull(f.plannedReleaseDateUtc),
              issueImmediately: issue,
              idempotencyKey: key,
              lines: rows.map((r) => ({
                reservationId: r.reservationId,
                approvedReleaseQuantity: num(r, 'approvedReleaseQuantity'),
                requiredEvidence: null,
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Release order created' });
              onClose();
              if (dd?.header?.id) {
                void navigate({ to: '/ops/warehouse/release-orders/$id', params: { id: dd.header.id } });
              }
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <PickField
          label="Released by"
          required
          options={OPERATOR_TYPES.map((t) => ({
            value: t,
            label: t === 'Internal' ? 'Our staff' : 'Warehouse vendor',
          }))}
          value={f.operatorType}
          onChange={set('operatorType')}
        />
        {f.operatorType === 'Vendor' ? (
          <LookupPick
            label="Warehouse vendor"
            spec={VENDOR}
            required
            value={f.operatorVendorId}
            onChange={set('operatorVendorId')}
          />
        ) : null}
        <TextField
          label="Planned release"
          type="datetime-local"
          value={f.plannedReleaseDateUtc}
          onChange={(e) => set('plannedReleaseDateUtc')(e.target.value)}
        />
        <TextField
          label="Deliver to"
          value={f.deliveryDestination}
          onChange={(e) => set('deliveryDestination')(e.target.value)}
        />
        <TextField
          label="Recipient"
          value={f.recipientName}
          onChange={(e) => set('recipientName')(e.target.value)}
        />
        <TextField
          label="Instructions"
          value={f.deliveryInstructions}
          onChange={(e) => set('deliveryInstructions')(e.target.value)}
        />
      </div>
      <LineGrid caption="Release lines" cols={cols} rows={rows} errors={errors} onChange={setRows} />
      {CheckRow('Issue now', issue, setIssue, 'An issued order can be picked straight away.')}
    </DocDialog>
  );
}

/** OP010.09–.10 release order — issue, pick, pack, dispatch, cancel. */
export function ReleaseOrderPage() {
  const { id, q } = useDoc<Detail>('release-orders');
  const can = useCan();
  const warehouses = useNames(WAREHOUSE);
  const customers = useNames(CUSTOMER);
  const [qa, setQa] = useState<QueryAction>();
  const [dialog, setDialog] = useState<'pick' | 'pack' | 'dispatch'>();
  const [vendorView, setVendorView] = useState(false);
  return (
    <DocFrame q={q} what="Release order">
      {(ro) => {
        const h = ro.header;
        const st = String(h.status);
        const working = st === 'Issued' || st === 'PartiallyDispatched';
        return (
          <>
            <PageHeader
              title={`Release ${d(h.releaseNumber)}`}
              description={`${customers[String(h.customerId)] ?? 'Customer'} · ${warehouses[String(h.warehouseId)] ?? 'warehouse'}`}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.releaseNumber ?? 'Release order') },
              ]}
              meta={<StatusBadge s={st} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions
                    documents={[{ code: 'RELEASE_ORDER', label: 'Release order' }, ...PACKING_LISTS]}
                    sourceResourceId={String(h.id)}
                    sourceLabel={String(h.releaseNumber ?? 'Release order')}
                  />
                  {can('outbound_view') ? (
                    <Button variant="secondary" onClick={() => setVendorView(true)}>
                      Vendor view
                    </Button>
                  ) : null}
                  {st === 'Draft' && can('release_manage') ? (
                    <Button
                      onClick={() =>
                        setQa({
                          title: 'Issue release order',
                          description: 'The floor (or the vendor) can start picking.',
                          path: whPath('release-orders', id, '/issue'),
                          query: { concurrencyStamp: h.concurrencyStamp },
                          confirmLabel: 'Issue',
                          done: 'Release order issued',
                        })
                      }
                    >
                      Issue
                    </Button>
                  ) : null}
                  {working && can('pick_pack') ? (
                    <>
                      <Button variant="secondary" onClick={() => setDialog('pick')}>
                        Record picking
                      </Button>
                      <Button variant="secondary" onClick={() => setDialog('pack')}>
                        Record packing
                      </Button>
                    </>
                  ) : null}
                  {working && can('dispatch_post') ? (
                    <Button onClick={() => setDialog('dispatch')}>Dispatch</Button>
                  ) : null}
                  {st !== 'Cancelled' && st !== 'Dispatched' && can('release_manage') ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setQa({
                          title: 'Cancel release order',
                          description: 'Anything not yet dispatched is cancelled.',
                          path: whPath('release-orders', id, '/cancel'),
                          query: { concurrencyStamp: h.concurrencyStamp },
                          reason: true,
                          danger: true,
                          confirmLabel: 'Cancel release',
                          done: 'Release order cancelled',
                        })
                      }
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  {
                    label: 'Outbound request',
                    value: (
                      <Link
                        to="/ops/warehouse/outbound/$id"
                        params={{ id: String(h.outboundRequestId) }}
                        className="text-brand underline"
                      >
                        Open request
                      </Link>
                    ),
                  },
                  {
                    label: 'Released by',
                    value: h.operatorType === 'Vendor' ? 'Warehouse vendor' : 'Our staff',
                  },
                  { label: 'Planned release', value: dt(h.plannedReleaseDateUtc) },
                  { label: 'Deliver to', value: d(h.deliveryDestination) },
                  { label: 'Recipient', value: d(h.recipientName) },
                  { label: 'Issued', value: dt(h.issuedAtUtc) },
                ]}
              />
            </Panel>
            <Panel title="Goods">
              <RowsTable
                caption="Release lines"
                rows={ro.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('sku', 'SKU', (r) => d(r.customerSku)),
                  col('b', 'Batch / expiry', (r) => `${d(r.batchLot)} · ${d(r.expiryDate)}`, false),
                  col('a', 'To release', (r) => `${qty(r.approvedReleaseQuantity)} ${d(r.baseUomCode)}`),
                  col('p', 'Picked', (r) => qty(r.pickedQuantity)),
                  col('k', 'Packed', (r) => qty(r.packedQuantity)),
                  col('d', 'Dispatched', (r) => qty(r.dispatchedQuantity)),
                  col('c', 'Cancelled', (r) => qty(r.cancelledQuantity), false),
                ]}
              />
            </Panel>
            {dialog === 'pick' || dialog === 'pack' ? (
              <PickPackDialog ro={ro} mode={dialog} onClose={() => setDialog(undefined)} />
            ) : null}
            {dialog === 'dispatch' ? <DispatchDialog ro={ro} onClose={() => setDialog(undefined)} /> : null}
            <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
            <VendorViewDialog
              open={vendorView}
              releaseId={String(h.id ?? id)}
              vendorId={h.operatorVendorId ? String(h.operatorVendorId) : null}
              onClose={() => setVendorView(false)}
            />
          </>
        );
      }}
    </DocFrame>
  );
}

function PickPackDialog({ ro, mode, onClose }: { ro: Detail; mode: 'pick' | 'pack'; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const locations = useLocations(String(ro.header.warehouseId));
  const left = (l: Row) =>
    mode === 'pick'
      ? Number(l.approvedReleaseQuantity) - Number(l.cancelledQuantity ?? 0) - Number(l.pickedQuantity)
      : Number(l.pickedQuantity) - Number(l.packedQuantity);
  const [rows, setRows] = useState<GridValue[]>(() =>
    ro.lines
      .filter((l) => left(l) > 0)
      .map((l) => ({
        releaseOrderLineId: String(l.id),
        sku: String(l.customerSku),
        left: `${qty(left(l))} ${d(l.baseUomCode)}`,
        quantity: String(left(l)),
        place: '',
        weightKg: '',
        evidenceReference: '',
      })),
  );
  const [errors, setErrors] = useState<Record<number, string>>();
  const [done, setDone] = useState(0);
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'left', label: mode === 'pick' ? 'To pick' : 'Picked, not packed', readOnly: true },
    { key: 'quantity', label: mode === 'pick' ? 'Picked' : 'Packed', kind: 'number' },
    mode === 'pick'
      ? {
          key: 'place',
          label: 'Staging location',
          kind: 'pick',
          options: (locations.data ?? [])
            .filter((l) => l.isActive)
            .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
        }
      : { key: 'place', label: 'Package reference', required: true },
    ...(mode === 'pack' ? [{ key: 'weightKg', label: 'Weight kg', kind: 'number' as const }] : []),
    { key: 'evidenceReference', label: 'Evidence' },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title={mode === 'pick' ? 'Record picking' : 'Record packing'}
      description={
        mode === 'pick'
          ? 'Leave a line at 0 to skip it.'
          : 'Every packed line needs a package (carton or pallet) reference.'
      }
      submitLabel="Save"
      pending={write.isPending}
      error={write.error}
      onSubmit={async () => {
        const todo = rows.filter((r) => num(r, 'quantity') > 0);
        const errs: Record<number, string> = {};
        rows.forEach((r, i) => {
          if (num(r, 'quantity') > 0 && mode === 'pack' && !(r.place ?? '').trim())
            errs[i] = 'Give the package reference.';
          if (!Number.isFinite(Number(r.quantity || 0)) || num(r, 'quantity') < 0)
            errs[i] = 'Enter a quantity of zero or more.';
        });
        setErrors(errs);
        if (Object.keys(errs).length || !todo.length) return;
        // One request per line (the server records picking and packing events line by line).
        for (const r of todo) {
          try {
            await write.mutateAsync({
              method: 'post',
              path: whPath('release-orders', ro.header.id, mode === 'pick' ? '/pick' : '/pack'),
              body:
                mode === 'pick'
                  ? {
                      releaseOrderLineId: r.releaseOrderLineId,
                      pickedQuantity: num(r, 'quantity'),
                      stagingLocationId: r.place || null,
                      evidenceReference: r.evidenceReference || null,
                      idempotencyKey: newIdempotencyKey(),
                    }
                  : {
                      releaseOrderLineId: r.releaseOrderLineId,
                      packageReference: (r.place ?? '').trim(),
                      packedQuantity: num(r, 'quantity'),
                      pickingEventId: null,
                      weightKg: r.weightKg ? Number(r.weightKg) : null,
                      evidenceReference: r.evidenceReference || null,
                      idempotencyKey: newIdempotencyKey(),
                    },
            });
            setDone((x) => x + 1);
          } catch {
            return;
          }
        }
        toast({ title: mode === 'pick' ? 'Picking recorded' : 'Packing recorded' });
        onClose();
      }}
    >
      {rows.length ? (
        <LineGrid
          caption={mode === 'pick' ? 'Picking' : 'Packing'}
          cols={cols}
          rows={rows}
          errors={errors}
          onChange={setRows}
        />
      ) : (
        <p className="text-body-s text-fg-muted">
          {mode === 'pick' ? 'Everything is picked.' : 'Nothing is waiting to be packed.'}
        </p>
      )}
      {done ? <p className="text-caption text-fg-muted">{done} line(s) saved.</p> : null}
    </DocDialog>
  );
}

/** POST /dispatches — posts the stock out (picking and packing must cover the quantity). */
function DispatchDialog({ ro, onClose }: { ro: Detail; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const [rows, setRows] = useState<GridValue[]>(() =>
    ro.lines
      .filter((l) => Number(l.packedQuantity) - Number(l.dispatchedQuantity) > 0)
      .map((l) => ({
        releaseOrderLineId: String(l.id),
        sku: String(l.customerSku),
        ready: `${qty(Number(l.packedQuantity) - Number(l.dispatchedQuantity))} ${d(l.baseUomCode)}`,
        dispatchedSourceQuantity: String(Number(l.packedQuantity) - Number(l.dispatchedQuantity)),
      })),
  );
  const [f, setF] = useState({
    actualDispatchDateUtc: '',
    vehicleReference: '',
    destinationAddress: String(ro.header.deliveryDestination ?? ''),
    carrierVendorId: '',
    evidenceReference: '',
    // BE-180 dispatch details; export references default from the release order (BE-181).
    driverName: '',
    driverPhone: '',
    deliveryNoteNumber: '',
    invoiceReference: String(ro.header.invoiceReference ?? ''),
    incoterms: String(ro.header.incoterms ?? ''),
    handlingInstructions: String(ro.header.handlingInstructions ?? ''),
  });
  const [errors, setErrors] = useState<Record<number, string>>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'ready', label: 'Packed, not sent', readOnly: true },
    { key: 'dispatchedSourceQuantity', label: 'Dispatch', kind: 'number', required: true },
  ];
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Dispatch goods"
      description="Takes the goods out of stock. Only picked and packed quantities can leave."
      submitLabel="Post dispatch"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols, ['dispatchedSourceQuantity']);
        setErrors(errs);
        if (Object.keys(errs).length || !rows.length) return;
        write.mutate(
          {
            method: 'post',
            path: `${WH}/dispatches`,
            body: {
              releaseOrderId: ro.header.id,
              concurrencyStamp: ro.header.concurrencyStamp,
              actualDispatchDateUtc: isoOrNull(f.actualDispatchDateUtc),
              vehicleReference: f.vehicleReference.trim() || null,
              destinationAddress: f.destinationAddress.trim() || null,
              carrierVendorId: f.carrierVendorId || null,
              evidenceReference: f.evidenceReference.trim() || null,
              driverName: f.driverName.trim() || null,
              driverPhone: f.driverPhone.trim() || null,
              deliveryNoteNumber: f.deliveryNoteNumber.trim() || null,
              invoiceReference: f.invoiceReference.trim() || null,
              incoterms: f.incoterms.trim() || null,
              handlingInstructions: f.handlingInstructions.trim() || null,
              completeLinkedJobService: false,
              idempotencyKey: key,
              lines: rows.map((r) => ({
                releaseOrderLineId: r.releaseOrderLineId,
                dispatchedSourceQuantity: num(r, 'dispatchedSourceQuantity'),
                sourceUomCode: null,
                evidenceReference: null,
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Dispatch posted' });
              onClose();
              if (dd?.header?.id) {
                void navigate({ to: '/ops/warehouse/dispatches/$id', params: { id: dd.header.id } });
              }
            },
          },
        );
      }}
    >
      {rows.length ? (
        <LineGrid caption="Dispatch" cols={cols} rows={rows} errors={errors} onChange={setRows} />
      ) : (
        <p className="text-body-s text-fg-muted">
          Nothing is packed and waiting. Record picking and packing first.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Dispatched at"
          type="datetime-local"
          value={f.actualDispatchDateUtc}
          onChange={(e) => set('actualDispatchDateUtc')(e.target.value)}
          hint="Blank = now."
        />
        <TextField
          label="Vehicle"
          value={f.vehicleReference}
          onChange={(e) => set('vehicleReference')(e.target.value)}
        />
        <LookupPick
          label="Carrier"
          spec={VENDOR}
          value={f.carrierVendorId}
          onChange={set('carrierVendorId')}
          allLabel="Own transport"
        />
        <TextField
          label="Destination"
          value={f.destinationAddress}
          onChange={(e) => set('destinationAddress')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={f.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
        <TextField label="Driver" value={f.driverName} onChange={(e) => set('driverName')(e.target.value)} />
        <TextField
          label="Driver phone"
          type="tel"
          value={f.driverPhone}
          onChange={(e) => set('driverPhone')(e.target.value)}
        />
        <TextField
          label="Delivery note number"
          value={f.deliveryNoteNumber}
          onChange={(e) => set('deliveryNoteNumber')(e.target.value)}
        />
        <TextField
          label="Invoice reference"
          value={f.invoiceReference}
          onChange={(e) => set('invoiceReference')(e.target.value)}
          hint="Printed on the export packing list."
        />
        <TextField label="Incoterms" value={f.incoterms} onChange={(e) => set('incoterms')(e.target.value)} />
        <TextField
          label="Handling instructions"
          value={f.handlingInstructions}
          onChange={(e) => set('handlingInstructions')(e.target.value)}
        />
      </div>
    </DocDialog>
  );
}

/** Dispatch — GET /dispatches/{id}; record POD, record a return, record a loss. */
export function DispatchPage() {
  const { q } = useDoc<Detail>('dispatches');
  const can = useCan();
  const outCats = categoryOptions(
    useDiscrepancyCategories(can('discrepancy_manage')).data?.outboundCategories,
  );
  const customers = useNames(CUSTOMER);
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [dialog, setDialog] = useState<'pod' | 'return' | 'import'>();
  return (
    <DocFrame q={q} what="Dispatch">
      {(dp) => {
        const h = dp.header;
        const open = dp.lines.some(
          (l) =>
            Number(l.dispatchedBaseQuantity) -
              Number(l.deliveredBaseQuantity) -
              Number(l.returnedBaseQuantity) -
              Number(l.confirmedLossBaseQuantity) >
            0,
        );
        return (
          <>
            <PageHeader
              title={`Dispatch ${d(h.dispatchNumber)}`}
              description={customers[String(h.customerId)] ?? undefined}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.dispatchNumber ?? 'Dispatch') },
              ]}
              meta={
                <div className="flex flex-wrap gap-2">
                  <StatusBadge s={h.status} />
                  <StatusBadge s={h.postingStatus} label="Stock" />
                </div>
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions
                    documents={PACKING_LISTS}
                    sourceResourceId={String(h.id)}
                    sourceLabel={String(h.dispatchNumber ?? 'Dispatch')}
                  />
                  {open && can('pod_manage') ? (
                    <Button onClick={() => setDialog('pod')}>Record delivery (POD)</Button>
                  ) : null}
                  {open && can('pod_manage') ? (
                    <Button variant="secondary" onClick={() => setDialog('import')}>
                      Import POD file
                    </Button>
                  ) : null}
                  {can('return_manage') ? (
                    <Button variant="secondary" onClick={() => setDialog('return')}>
                      Record return
                    </Button>
                  ) : null}
                  {can('discrepancy_manage') ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setAction({
                          title: 'Record a transit loss or shortage',
                          description:
                            'A confirmed transit loss on a line closes that quantity once the discrepancy is resolved.',
                          schema: 'RecordOutboundDiscrepancyRequest',
                          include: [
                            'category',
                            'dispatchLineId',
                            'expectedQuantity',
                            'actualQuantity',
                            'uomCode',
                            'evidenceReference',
                          ],
                          required: ['category', 'expectedQuantity', 'actualQuantity', 'uomCode'],
                          options: {
                            ...(outCats.length ? { category: outCats } : {}),
                            dispatchLineId: dp.lines.map((l) => ({
                              value: String(l.id),
                              label: `Line ${d(l.lineNumber)} · ${qty(l.dispatchedBaseQuantity)} ${d(l.baseUomCode)}`,
                            })),
                          },
                          lookups: { uomCode: { resource: 'uoms', value: 'code' } },
                          extra: { dispatchId: h.id, outboundRequestId: h.outboundRequestId },
                          path: `${WH}/outbound-discrepancies`,
                          submitLabel: 'Record',
                          done: 'Discrepancy recorded',
                        })
                      }
                    >
                      Loss / shortage
                    </Button>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Dispatched', value: dt(h.actualDispatchDateUtc) },
                  { label: 'Vehicle', value: d(h.vehicleReference) },
                  { label: 'Destination', value: d(h.destinationAddress) },
                  { label: 'Driver', value: d(h.driverName) },
                  { label: 'Driver phone', value: d(h.driverPhone) },
                  { label: 'Delivery note', value: d(h.deliveryNoteNumber) },
                  {
                    label: 'Release status',
                    value: h.actualReleaseStatus ? <StatusBadge s={h.actualReleaseStatus} /> : '—',
                  },
                  { label: 'Invoice reference', value: d(h.invoiceReference) },
                  { label: 'Incoterms', value: d(h.incoterms) },
                  { label: 'Handling instructions', value: d(h.handlingInstructions) },
                  {
                    label: 'Net · gross weight',
                    value:
                      h.totalNetWeightKg == null && h.totalGrossWeightKg == null
                        ? '—'
                        : `${qty(h.totalNetWeightKg)} · ${qty(h.totalGrossWeightKg)} kg`,
                  },
                  { label: 'Volume', value: h.totalVolumeCbm == null ? '—' : `${qty(h.totalVolumeCbm)} CBM` },
                  {
                    label: 'Release order',
                    value: (
                      <Link
                        to="/ops/warehouse/release-orders/$id"
                        params={{ id: String(h.releaseOrderId) }}
                        className="text-brand underline"
                      >
                        Open release order
                      </Link>
                    ),
                  },
                  {
                    label: 'Outbound request',
                    value: (
                      <Link
                        to="/ops/warehouse/outbound/$id"
                        params={{ id: String(h.outboundRequestId) }}
                        className="text-brand underline"
                      >
                        Open request
                      </Link>
                    ),
                  },
                  { label: 'Evidence', value: d(h.evidenceReference) },
                ]}
              />
            </Panel>
            <Panel title="Goods">
              <RowsTable
                caption="Dispatch lines"
                rows={dp.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('b', 'Batch / serial', (r) => `${d(r.batchLot)} · ${d(r.serialNumber)}`),
                  col('q', 'Dispatched', (r) => `${qty(r.dispatchedBaseQuantity)} ${d(r.baseUomCode)}`),
                  col('dl', 'Delivered', (r) => qty(r.deliveredBaseQuantity)),
                  col('rt', 'Returned', (r) => qty(r.returnedBaseQuantity)),
                  col('l', 'Lost', (r) => qty(r.confirmedLossBaseQuantity), false),
                ]}
              />
            </Panel>
            {dialog === 'pod' ? <PodDialog dp={dp} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'return' ? <ReturnDialog dp={dp} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'import' ? (
              <ImportDialog
                open
                kinds={['POD']}
                fixed={{
                  customerId: String(h.customerId ?? ''),
                  warehouseId: String(h.warehouseId ?? ''),
                  sourceDispatchId: h.id,
                  sourceReleaseOrderId: h.releaseOrderId ? String(h.releaseOrderId) : undefined,
                }}
                onClose={() => setDialog(undefined)}
              />
            ) : null}
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </DocFrame>
  );
}

function PodDialog({ dp, onClose }: { dp: Detail; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const [rows, setRows] = useState<GridValue[]>(() =>
    dp.lines.map((l) => {
      const left =
        Number(l.dispatchedBaseQuantity) -
        Number(l.deliveredBaseQuantity) -
        Number(l.returnedBaseQuantity) -
        Number(l.confirmedLossBaseQuantity);
      return {
        dispatchLineId: String(l.id),
        line: `Line ${d(l.lineNumber)} ${l.batchLot ? `· ${String(l.batchLot)}` : ''}`,
        left: `${qty(left)} ${d(l.baseUomCode)}`,
        deliveredSourceQuantity: String(Math.max(left, 0)),
        rejectedBaseQuantity: '0',
        damagedBaseQuantity: '0',
        deliveryException: '',
      };
    }),
  );
  const [f, setF] = useState({
    recipientName: '',
    deliveryDateUtc: '',
    evidenceReference: '',
    externalPodReference: '',
  });
  const [verify, setVerify] = useState(true);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'line', label: 'Goods', readOnly: true },
    { key: 'left', label: 'Awaiting', readOnly: true },
    { key: 'deliveredSourceQuantity', label: 'Delivered', kind: 'number', required: true },
    { key: 'rejectedBaseQuantity', label: 'Rejected', kind: 'number' },
    { key: 'damagedBaseQuantity', label: 'Damaged', kind: 'number' },
    { key: 'deliveryException', label: 'Exception note' },
  ];
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Record proof of delivery"
      description="Confirms what the recipient accepted. Verifying needs the recipient's name and evidence (a signed POD reference)."
      submitLabel={verify ? 'Record and verify' : 'Record'}
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (verify && (!f.recipientName.trim() || !f.evidenceReference.trim()))
          return setProblem('To verify now, give the recipient and the evidence reference.');
        const errs = checkLines(rows, cols);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${WH}/pods`,
            body: {
              dispatchId: dp.header.id,
              externalPodReference: f.externalPodReference.trim() || null,
              deliveryDateUtc: isoOrNull(f.deliveryDateUtc),
              recipientName: f.recipientName.trim() || null,
              recipientAck: null,
              attachmentId: null,
              evidenceReference: f.evidenceReference.trim() || null,
              verifyImmediately: verify,
              completeLinkedJobService: false,
              idempotencyKey: key,
              lines: rows.map((r) => ({
                dispatchLineId: r.dispatchLineId,
                deliveredSourceQuantity: num(r, 'deliveredSourceQuantity'),
                rejectedBaseQuantity: num(r, 'rejectedBaseQuantity'),
                damagedBaseQuantity: num(r, 'damagedBaseQuantity'),
                deliveryException: r.deliveryException || null,
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Delivery recorded' });
              onClose();
              if (dd?.header?.id) {
                void navigate({ to: '/ops/warehouse/pods/$id', params: { id: dd.header.id } });
              }
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Recipient"
          required={verify}
          value={f.recipientName}
          onChange={(e) => set('recipientName')(e.target.value)}
        />
        <TextField
          label="Delivered at"
          type="datetime-local"
          value={f.deliveryDateUtc}
          onChange={(e) => set('deliveryDateUtc')(e.target.value)}
          hint="Blank = now."
        />
        <TextField
          label="Evidence reference"
          required={verify}
          value={f.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
          hint="Signed POD number or photo reference."
        />
        <TextField
          label="Customer POD number"
          value={f.externalPodReference}
          onChange={(e) => set('externalPodReference')(e.target.value)}
        />
      </div>
      <LineGrid caption="Delivered goods" cols={cols} rows={rows} fixed errors={errors} onChange={setRows} />
      {CheckRow('Verify now', verify, setVerify)}
    </DocDialog>
  );
}

function ReturnDialog({ dp, onClose }: { dp: Detail; onClose: () => void }) {
  const navigate = useNavigate();
  const write = useWhWrite();
  const toast = useToast();
  const locations = useLocations(String(dp.header.warehouseId));
  const [rows, setRows] = useState<GridValue[]>(() =>
    dp.lines.map((l) => ({
      dispatchLineId: String(l.id),
      line: `Line ${d(l.lineNumber)} ${l.batchLot ? `· ${String(l.batchLot)}` : ''}`,
      sent: `${qty(l.dispatchedBaseQuantity)} ${d(l.baseUomCode)}`,
      returnedSourceQuantity: '0',
      reportedConditionCode: 'GOOD',
      warehouseLocationId: '',
    })),
  );
  const [f, setF] = useState({ reason: '', returningParty: '', evidenceReference: '' });
  const [post, setPost] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'line', label: 'Goods', readOnly: true },
    { key: 'sent', label: 'Dispatched', readOnly: true },
    { key: 'returnedSourceQuantity', label: 'Returned', kind: 'number' },
    { key: 'reportedConditionCode', label: 'Condition', kind: 'pick', options: conditionOptions },
    {
      key: 'warehouseLocationId',
      label: 'Location',
      kind: 'pick',
      options: (locations.data ?? [])
        .filter((l) => l.isActive)
        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
    },
  ];
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Record goods returned"
      description="Returned goods come back into stock once verified. Enter only the lines that came back."
      submitLabel={post ? 'Record and post to stock' : 'Record return'}
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        const todo = rows.filter((r) => num(r, 'returnedSourceQuantity') > 0);
        if (!f.reason.trim()) return setProblem('Give the reason for the return.');
        if (!todo.length) return setProblem('Enter the quantity returned on at least one line.');
        if (post && !f.evidenceReference.trim())
          return setProblem('Posting now needs an evidence reference.');
        setErrors(checkLines(rows, cols));
        write.mutate(
          {
            method: 'post',
            path: `${WH}/returns`,
            body: {
              dispatchId: dp.header.id,
              podId: null,
              destinationWarehouseId: null,
              reason: f.reason.trim(),
              returningParty: f.returningParty.trim() || null,
              evidenceReference: f.evidenceReference.trim() || null,
              verifyAndPostImmediately: post,
              idempotencyKey: key,
              lines: todo.map((r) => ({
                dispatchLineId: r.dispatchLineId,
                returnedSourceQuantity: num(r, 'returnedSourceQuantity'),
                reportedConditionCode: r.reportedConditionCode || 'GOOD',
                warehouseLocationId: r.warehouseLocationId || null,
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Return recorded' });
              onClose();
              if (dd?.header?.id) {
                void navigate({ to: '/ops/warehouse/returns/$id', params: { id: dd.header.id } });
              }
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Reason" required value={f.reason} onChange={(e) => set('reason')(e.target.value)} />
        <TextField
          label="Returned by"
          value={f.returningParty}
          onChange={(e) => set('returningParty')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          value={f.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
      </div>
      <LineGrid caption="Returned goods" cols={cols} rows={rows} fixed errors={errors} onChange={setRows} />
      {CheckRow('Verify and post to stock now', post, setPost)}
    </DocDialog>
  );
}

/** Proof of delivery — verify, correct, customer delivery confirmation. */
export function PodPage() {
  const { id, q } = useDoc<Detail>('pods');
  const can = useCan();
  const write = useWhWrite();
  const toast = useToast();
  const [action, setAction] = useState<ActionSpec>();
  const [output, setOutput] = useState<Row>();
  return (
    <DocFrame q={q} what="Proof of delivery">
      {(p) => {
        const h = p.header;
        const verified = h.verificationStatus === 'Verified';
        return (
          <>
            <PageHeader
              title={`POD ${d(h.podNumber)}`}
              crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: String(h.podNumber ?? 'POD') }]}
              meta={<StatusBadge s={h.verificationStatus} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  {/* BE-009: the POD document is generated from this verified POD record, not the release order. */}
                  {verified ? (
                    <PrintExportActions
                      documents={[{ code: 'POD', label: 'Proof of delivery' }]}
                      sourceResourceId={String(h.id ?? id)}
                      sourceLabel={String(h.podNumber ?? 'POD')}
                    />
                  ) : null}
                  {!verified && can('pod_manage') ? (
                    <Button
                      onClick={() =>
                        setAction({
                          title: 'Verify proof of delivery',
                          description: 'Needs the recipient and evidence on the POD.',
                          schema: 'VerifyWarehousePodRequest',
                          include: ['evidenceReference'],
                          initial: { evidenceReference: h.evidenceReference },
                          extra: { concurrencyStamp: h.concurrencyStamp, completeLinkedJobService: false },
                          path: whPath('pods', id, '/verify'),
                          submitLabel: 'Verify',
                          done: 'POD verified',
                        })
                      }
                    >
                      Verify
                    </Button>
                  ) : null}
                  {can('pod_manage') ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setAction({
                          title: 'Correct delivered quantity',
                          description:
                            'A negative change reduces the delivered quantity. It cannot go below zero or above what was dispatched.',
                          schema: 'CorrectPodRequest',
                          include: ['podLineId', 'quantityDelta', 'reason'],
                          required: ['podLineId', 'quantityDelta', 'reason'],
                          options: {
                            podLineId: p.lines.map((l) => ({
                              value: String(l.id),
                              label: `Line ${d(l.lineNumber)} · ${qty(l.deliveredBaseQuantity)} ${d(l.baseUomCode)}`,
                            })),
                          },
                          extra: { concurrencyStamp: h.concurrencyStamp, reconcileJobExecution: false },
                          check: (b) =>
                            Number(b.quantityDelta) === 0 ? 'The change cannot be zero.' : undefined,
                          path: whPath('pods', id, '/correct'),
                          submitLabel: 'Post correction',
                          done: 'POD corrected',
                        })
                      }
                    >
                      Correct
                    </Button>
                  ) : null}
                  {verified && can('delivery_output') ? (
                    <Button
                      variant="secondary"
                      disabled={write.isPending}
                      onClick={() =>
                        write.mutate(
                          { method: 'post', path: whPath('pods', id, '/customer-output') },
                          {
                            onSuccess: (r) => {
                              toast({ title: 'Delivery confirmation prepared' });
                              setOutput(r);
                            },
                          },
                        )
                      }
                    >
                      Delivery confirmation
                    </Button>
                  ) : null}
                </div>
              }
            />
            {write.error && !action ? <ErrorNote error={write.error} /> : null}
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Delivered', value: dt(h.deliveryDateUtc) },
                  { label: 'Recipient', value: d(h.recipientName ?? h.recipientAck) },
                  { label: 'Evidence', value: d(h.evidenceReference) },
                  { label: 'Customer POD number', value: d(h.externalPodReference) },
                  {
                    label: 'Dispatch',
                    value: (
                      <Link
                        to="/ops/warehouse/dispatches/$id"
                        params={{ id: String(h.dispatchId) }}
                        className="text-brand underline"
                      >
                        Open dispatch
                      </Link>
                    ),
                  },
                  { label: 'Verified', value: dt(h.verifiedAtUtc) },
                ]}
              />
            </Panel>
            <Panel title="Delivered goods">
              <RowsTable
                caption="POD lines"
                rows={p.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('q', 'Delivered', (r) => `${qty(r.deliveredBaseQuantity)} ${d(r.baseUomCode)}`),
                  col(
                    'r',
                    'Rejected · damaged',
                    (r) => `${qty(r.rejectedBaseQuantity)} · ${qty(r.damagedBaseQuantity)}`,
                  ),
                  col('b', 'Batch / serial', (r) => `${d(r.batchLot)} · ${d(r.serialNumber)}`, false),
                  col('e', 'Exception', (r) => d(r.deliveryException), false),
                ]}
              />
            </Panel>
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
            {can('delivery_output') ? (
              <OutputsPanel kind="delivery" sourceId={id} onOpen={(o) => setOutput(o as unknown as Row)} />
            ) : null}
            <OutputDialog kind="delivery" output={output} onClose={() => setOutput(undefined)} />
          </>
        );
      }}
    </DocFrame>
  );
}
