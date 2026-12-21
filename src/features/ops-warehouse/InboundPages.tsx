import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import {
  ActionDialog,
  d,
  dt,
  newIdempotencyKey,
  type ActionSpec,
  type Row,
} from '@/features/ops-shared/ops-ui';
import { LineGrid, checkLines, useNames, type GridCol, type GridValue } from '@/features/ops-shared/LineGrid';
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
import { CheckRow, DocDialog, GrnForm, conditionOptions } from './WhForms';
import { ReceivingExceptionsPanel, VerificationEventsPanel } from './GrnExtras';
import { lineProblems, originCols, useCountryOptions } from './line-extras';
import { containersFromJson, fmt, palletSplitProblems, type PalletSplit } from './stock-logic';
import {
  CUSTOMER,
  WAREHOUSE,
  WH,
  qty,
  useLocations,
  useWhGet,
  useWhWrite,
  whPath,
  withQuery,
  words,
  type Detail,
  type Register,
  type InboundRow,
  distinctProductLists,
} from './wh-api';
import { PrintExportActions } from '@/features/documents/PrintButton';

/** OP010.02 product list — GET /product-lists/{id}; confirm, amend, close, receive (GRN). */
export function ProductListPage() {
  const { id, q } = useDoc<Detail>('product-lists');
  const can = useCan();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const [qa, setQa] = useState<QueryAction>();
  const [action, setAction] = useState<ActionSpec>();
  const [receiving, setReceiving] = useState(false);
  const write = useWhWrite();
  return (
    <DocFrame q={q} what="Product list">
      {(pl) => {
        const h = pl.header;
        const st = String(h.operationalStatus);
        const closed = st === 'Closed' || st === 'CancelledRemainder';
        return (
          <>
            <PageHeader
              title={`Product list ${d(h.plNumber)}`}
              description={`${customers[String(h.customerId)] ?? 'Customer'} → ${warehouses[String(h.warehouseId)] ?? 'warehouse'}`}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.plNumber ?? 'Product list') },
              ]}
              meta={<StatusBadge s={st} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.plNumber ?? 'Product list')} />
                  {['Draft', 'Imported'].includes(st) && can('pl_manage') ? (
                    <Button
                      onClick={() =>
                        setQa({
                          title: 'Confirm product list',
                          description: 'A confirmed list is ready for receiving against it.',
                          path: whPath('product-lists', id, '/confirm'),
                          query: { concurrencyStamp: h.concurrencyStamp },
                          confirmLabel: 'Confirm',
                          done: 'Product list confirmed',
                        })
                      }
                    >
                      Confirm
                    </Button>
                  ) : null}
                  {!closed && can('grn_manage') ? (
                    <Button
                      variant={st === 'Confirmed' ? 'primary' : 'secondary'}
                      onClick={() => setReceiving(true)}
                    >
                      Receive goods
                    </Button>
                  ) : null}
                  {!closed && can('pl_manage') ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setAction({
                            title: 'Amend product list',
                            description:
                              'Creates a new version. Lines already received cannot be reduced below what was received.',
                            schema: 'AmendProductListRequest',
                            include: [
                              'amendmentReason',
                              'expectedArrivalUtc',
                              'shipmentReference',
                              'remarks',
                            ],
                            required: ['amendmentReason'],
                            initial: { ...h },
                            extra: { concurrencyStamp: h.concurrencyStamp, lines: null },
                            path: whPath('product-lists', id, '/amend'),
                            submitLabel: 'Save amendment',
                            done: 'Product list amended',
                          })
                        }
                      >
                        Amend
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          setAction({
                            title: 'Close product list',
                            description: 'No more goods are expected against this list.',
                            schema: 'CloseProductListRequest',
                            include: ['reason'],
                            required: ['reason'],
                            extra: { concurrencyStamp: h.concurrencyStamp },
                            path: whPath('product-lists', id, '/close'),
                            submitLabel: 'Close list',
                            done: 'Product list closed',
                          })
                        }
                      >
                        Close
                      </Button>
                    </>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Customer', value: customers[String(h.customerId)] ?? d(h.customerId) },
                  { label: 'Warehouse', value: warehouses[String(h.warehouseId)] ?? d(h.warehouseId) },
                  { label: 'Version', value: d(h.currentVersion) },
                  { label: 'Expected arrival', value: dt(h.expectedArrivalUtc) },
                  { label: 'Shipment reference', value: d(h.shipmentReference) },
                  { label: 'Container', value: d(h.containerNumber) },
                  { label: 'Customer reference', value: d(h.customerExternalRef) },
                  { label: 'Remarks', value: d(h.remarks) },
                  { label: 'Last activity', value: dt(h.lastActivityAtUtc) },
                ]}
              />
            </Panel>
            <Panel title="Expected goods">
              <RowsTable
                caption="Expected goods"
                rows={pl.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('sku', 'SKU', (r) => (
                    <div>
                      <span className="font-medium">{d(r.customerSku)}</span>
                      <span className="block text-caption text-fg-muted">{d(r.descriptionSnapshot)}</span>
                    </div>
                  )),
                  col('q', 'Expected', (r) => `${qty(r.expectedQuantity)} ${d(r.sourceUomCode)}`),
                  col('b', 'Base qty', (r) => `${qty(r.baseExpectedQuantity)} ${d(r.baseUomCode)}`, false),
                  col(
                    'bt',
                    'Batch / produced / expiry',
                    (r) =>
                      `${d(r.expectedBatchLot)} · ${d(r.expectedProductionDate)} · ${d(r.expectedExpiryDate)}`,
                    false,
                  ),
                  col(
                    'or',
                    'Origin · HS',
                    (r) => [r.originCountryCode, r.hsCode].filter(Boolean).join(' · ') || '—',
                    false,
                  ),
                  col('c', 'Condition', (r) => words(r.expectedConditionCode), false),
                ]}
              />
            </Panel>
            {can('reconcile') ? <PlReconciliation pl={pl} /> : null}
            {receiving ? <GrnForm open fromPl={pl} onClose={() => setReceiving(false)} /> : null}
            <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </DocFrame>
  );
}

/** GET /reconciliation for one product list: expected vs reported vs verified per SKU. */
function PlReconciliation({ pl }: { pl: Detail }) {
  const h = pl.header;
  const q = useWhGet<Row & { lines: Row[] }>(
    withQuery(`${WH}/reconciliation`, {
      customerId: String(h.customerId),
      warehouseId: String(h.warehouseId),
      productListId: h.id,
    }),
  );
  return (
    <Panel title="Received against this list">
      {q.error ? <ErrorNote error={q.error} /> : null}
      {q.data ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone="neutral">Expected {qty(q.data.totalExpectedBase)}</Badge>
            <Badge tone="info">Reported {qty(q.data.totalReportedBase)}</Badge>
            <Badge tone="success">Verified {qty(q.data.totalVerifiedBase)}</Badge>
            <Badge tone="warning">Pending {qty(q.data.totalPendingBase)}</Badge>
            {Number(q.data.grossShortageBase) > 0 ? (
              <Badge tone="danger">Short {qty(q.data.grossShortageBase)}</Badge>
            ) : null}
            {Number(q.data.grossExcessBase) > 0 ? (
              <Badge tone="warning">Excess {qty(q.data.grossExcessBase)}</Badge>
            ) : null}
          </div>
          <RowsTable
            caption="Reconciliation by SKU"
            rows={q.data.lines ?? []}
            columns={[
              col('sku', 'SKU', (r) => d(r.customerSku)),
              col('e', 'Expected', (r) => qty(r.expectedBaseQuantity)),
              col('r', 'Reported', (r) => qty(r.reportedReceivedBaseQuantity)),
              col('v', 'Verified', (r) => qty(r.verifiedReceivedBaseQuantity)),
              col(
                's',
                'Short / excess',
                (r) => `${qty(r.confirmedShortageBaseQuantity)} / ${qty(r.excessBaseQuantity)}`,
                false,
              ),
              col(
                'c',
                'Good · damaged · held',
                (r) =>
                  `${qty(r.goodBaseQuantity)} · ${qty(r.damagedBaseQuantity)} · ${qty(r.heldBaseQuantity)}`,
                false,
              ),
              col(
                'm',
                '',
                (r) =>
                  r.hasBatchOrExpiryMismatch ? <Badge tone="warning">Batch/expiry mismatch</Badge> : null,
                false,
              ),
            ]}
          />
        </div>
      ) : null}
    </Panel>
  );
}

/** OP010.03–.05 goods receipt — GET /grns/{id}; allocate, verify & post, putaway, correct, customer GRN. */
export function GrnPage() {
  const { id, q } = useDoc<Detail>('grns');
  const can = useCan();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const write = useWhWrite();
  const toast = useToast();
  const [dialog, setDialog] = useState<'verify' | 'allocate' | 'putaway' | 'correct'>();
  const [output, setOutput] = useState<Row>();
  return (
    <DocFrame q={q} what="Goods receipt">
      {(g) => {
        const h = g.header;
        const posted = ['Posted', 'PartiallyPosted', 'Corrected'].includes(String(h.postingStatus));
        const fullyPosted = String(h.postingStatus) === 'Posted';
        return (
          <>
            <PageHeader
              title={`GRN ${d(h.grnNumber)}`}
              description={`${customers[String(h.customerId)] ?? 'No customer yet'} · ${warehouses[String(h.warehouseId)] ?? 'warehouse'}`}
              crumbs={[{ label: 'Warehouse', to: '/ops/warehouse' }, { label: String(h.grnNumber ?? 'GRN') }]}
              meta={
                <div className="flex flex-wrap gap-2">
                  <StatusBadge s={h.receiptStatus} />
                  <StatusBadge s={h.verificationStatus} label="Verification" />
                  <StatusBadge s={h.postingStatus} label="Stock" />
                </div>
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.grnNumber ?? 'GRN')} />
                  {!fullyPosted && can('verify') ? (
                    <Button onClick={() => setDialog('verify')}>Verify &amp; post</Button>
                  ) : null}
                  {!fullyPosted && can('grn_manage') ? (
                    <Button variant="secondary" onClick={() => setDialog('allocate')}>
                      Match to product list
                    </Button>
                  ) : null}
                  {posted && can('putaway') ? (
                    <Button variant="secondary" onClick={() => setDialog('putaway')}>
                      Put away
                    </Button>
                  ) : null}
                  {posted && can('receipt_correct') ? (
                    <Button variant="secondary" onClick={() => setDialog('correct')}>
                      Correct quantity
                    </Button>
                  ) : null}
                  {['Posted', 'Corrected'].includes(String(h.postingStatus)) &&
                  h.customerId &&
                  can('customer_grn_output') ? (
                    <Button
                      variant="secondary"
                      disabled={write.isPending}
                      onClick={() =>
                        write.mutate(
                          { method: 'post', path: whPath('grns', id, '/customer-output') },
                          {
                            onSuccess: (r) => {
                              toast({ title: 'Customer GRN prepared' });
                              setOutput(r);
                            },
                          },
                        )
                      }
                    >
                      Customer GRN
                    </Button>
                  ) : null}
                </div>
              }
            />
            {write.error && !dialog ? <ErrorNote error={write.error} /> : null}
            {!h.customerId ? (
              <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
                This receipt has no customer yet. Match it to a product list (which sets the stock owner)
                before verifying.
              </p>
            ) : null}
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Received at', value: dt(h.receiptDateUtc) },
                  {
                    label: 'Operated by',
                    value: h.operatorType === 'Vendor' ? 'Warehouse vendor' : 'Our staff',
                  },
                  { label: 'Vendor GRN reference', value: d(h.vendorGrnReference) },
                  { label: 'Shipment reference', value: d(h.shipmentReference) },
                  { label: 'Goods before product list', value: h.isGoodsBeforePl ? 'Yes' : 'No' },
                  { label: 'Version', value: d(h.currentVersion) },
                ]}
              />
            </Panel>
            <Panel title="Delivery">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Supplier', value: d(h.supplierName) },
                  { label: 'Supplier invoice', value: d(h.supplierInvoiceNumber) },
                  { label: 'Delivery note', value: d(h.deliveryNoteNumber) },
                  { label: 'Truck', value: d(h.truckNumber) },
                  {
                    label: 'Driver',
                    value: [h.driverName, h.driverPhone].filter(Boolean).join(' · ') || '—',
                  },
                  { label: 'Containers', value: containersFromJson(h.containerNumbersJson) || '—' },
                  { label: 'Seal number', value: d(h.sealNumber) },
                  { label: 'Bill of entry', value: d(h.billOfEntryReference) },
                  { label: 'Received by', value: d(h.receivedByName) },
                  {
                    label: 'Net · gross · packing weight',
                    value: `${fmt(h.totalNetWeightKg)} · ${fmt(h.totalGrossWeightKg)} · ${fmt(h.totalPackagingWeightKg)} kg`,
                  },
                  { label: 'Volume', value: h.totalVolumeCbm == null ? '—' : `${fmt(h.totalVolumeCbm)} CBM` },
                ]}
              />
            </Panel>
            <Panel title="Goods">
              <RowsTable
                caption="GRN lines"
                rows={g.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('sku', 'SKU', (r) => (
                    <div>
                      <span className="font-medium">{d(r.customerSku)}</span>
                      <span className="block text-caption text-fg-muted">{d(r.descriptionSnapshot)}</span>
                    </div>
                  )),
                  col('r', 'Received', (r) => `${qty(r.reportedActualQuantity)} ${d(r.sourceUomCode)}`),
                  col(
                    'c',
                    'Good · damaged · other',
                    (r) =>
                      `${qty(r.reportedGoodQuantity)} · ${qty(r.reportedDamagedQuantity)} · ${qty(r.reportedOtherConditionQuantity)}`,
                    false,
                  ),
                  col('v', 'Verified', (r) => qty(r.verifiedQuantity)),
                  col('p', 'In stock', (r) => `${qty(r.postedQuantity)} ${d(r.baseUomCode)}`),
                  col(
                    'b',
                    'Batch / produced / expiry',
                    (r) => `${d(r.actualBatchLot)} · ${d(r.actualProductionDate)} · ${d(r.actualExpiryDate)}`,
                    false,
                  ),
                  col(
                    'o',
                    'Origin · HS',
                    (r) => [r.originCountryCode, r.hsCode].filter(Boolean).join(' · ') || '—',
                    false,
                  ),
                  col(
                    'pl',
                    'Pallet · container',
                    (r) => `${d(r.palletReference)} · ${d(r.containerReference)}`,
                    false,
                  ),
                  col(
                    'w',
                    'Gross kg · CBM',
                    (r) =>
                      `${fmt(r.grossWeightKg)} · ${fmt(r.volumeCbm)}${r.isMeasurementOverridden ? ' (measured)' : ''}`,
                    false,
                  ),
                ]}
              />
            </Panel>
            {(g.verificationEvents ?? []).some((e) => e.palletReference) ? (
              <Panel title="Pallets">
                <RowsTable
                  caption="Pallets on this receipt"
                  rows={(g.verificationEvents ?? []).filter((e) => e.palletReference)}
                  columns={[
                    col('p', 'Pallet', (r) => <span className="font-medium">{d(r.palletReference)}</span>),
                    col('sku', 'SKU', (r) => d(g.lines.find((l) => l.id === r.grnLineId)?.customerSku)),
                    col('q', 'Quantity', (r) => `${fmt(r.baseVerifiedQuantity)} ${d(r.baseUomCode)}`),
                    col('b', 'Batch / expiry', (r) => `${d(r.batchLot)} · ${d(r.expiryDate)}`, false),
                    col('s', 'Posted', (r) => (r.isPosted ? 'Yes' : 'No'), false),
                  ]}
                />
              </Panel>
            ) : null}
            <Panel title="Matched to product lists">
              <RowsTable
                caption="Allocations"
                empty="Not matched to a product list"
                rows={g.allocations ?? []}
                columns={[
                  col('line', 'GRN line', (r) => d(g.lines.find((l) => l.id === r.grnLineId)?.customerSku)),
                  col('pl', 'Product list', (r) =>
                    r.productListId ? (
                      <Link
                        to="/ops/warehouse/product-lists/$id"
                        params={{ id: String(r.productListId) }}
                        className="text-brand underline"
                      >
                        Open list
                      </Link>
                    ) : (
                      '—'
                    ),
                  ),
                  col('q', 'Quantity', (r) => `${qty(r.allocatedSourceQuantity)} ${d(r.sourceUomCode)}`),
                  col('t', 'Type', (r) => words(r.allocationType), false),
                ]}
              />
            </Panel>
            <GrnMovements grn={g} />
            <VerificationEventsPanel grn={g} />
            <ReceivingExceptionsPanel grn={g} />
            {dialog === 'verify' ? <VerifyGrnDialog grn={g} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'allocate' ? <AllocateDialog grn={g} onClose={() => setDialog(undefined)} /> : null}
            {dialog === 'putaway' || dialog === 'correct' ? (
              <ReceiptEventDialog grn={g} mode={dialog} onClose={() => setDialog(undefined)} />
            ) : null}
            <Dialog open={!!output} onClose={() => setOutput(undefined)} title="Customer GRN">
              {output ? (
                <div className="space-y-3 text-body-s">
                  <DescriptionList
                    items={[
                      { label: 'Number', value: d(output.customerGrnNumber) },
                      { label: 'Version', value: d(output.outputVersion) },
                      { label: 'Generated', value: dt(output.generatedAtUtc) },
                      { label: 'PDF', value: 'Preview only — printable copy comes with document templates.' },
                    ]}
                  />
                  <Button variant="secondary" onClick={() => setOutput(undefined)}>
                    Close
                  </Button>
                </div>
              ) : null}
            </Dialog>
          </>
        );
      }}
    </DocFrame>
  );
}

/** Stock movements posted by this GRN (receipt events carry the ids putaway and correction need). */
function useGrnMovements(grn: Detail) {
  const h = grn.header;
  const q = useWhGet<Row[]>(
    withQuery(`${WH}/stock/movements`, {
      warehouseId: String(h.warehouseId),
      customerId: h.customerId ? String(h.customerId) : undefined,
      page: '1',
      pageSize: '200',
    }),
    !!h.customerId,
  );
  const rows = useMemo(() => (q.data ?? []).filter((m) => m.sourceDocumentId === h.id), [q.data, h.id]);
  return { q, rows };
}

function GrnMovements({ grn }: { grn: Detail }) {
  const can = useCan();
  const { q, rows } = useGrnMovements(grn);
  if (!can('movement_view') || !grn.header.customerId) return null;
  return (
    <Panel title="Stock movements">
      {q.error ? <ErrorNote error={q.error} /> : null}
      <RowsTable
        caption="Stock movements for this GRN"
        empty="No stock posted yet"
        rows={rows}
        columns={[
          col('t', 'When', (r) => dt(r.effectiveTimestampUtc)),
          col('k', 'Movement', (r) => words(r.movementType)),
          col('sku', 'SKU', (r) => d(grn.lines.find((l) => l.id === r.sourceLineId)?.customerSku)),
          col(
            'q',
            'Quantity',
            (r) =>
              `${Number(r.baseQuantityDelta) > 0 ? '+' : ''}${qty(r.baseQuantityDelta)} ${d(r.baseUomCode)}`,
          ),
          col('c', 'Condition', (r) => words(r.conditionCode), false),
          col('why', 'Reason', (r) => d(r.reason), false),
        ]}
      />
    </Panel>
  );
}

/** POST /grns/{id}/verify-and-post: physical check per line; eligible = verified − damaged − held − quarantined. */
function VerifyGrnDialog({ grn, onClose }: { grn: Detail; onClose: () => void }) {
  const can = useCan();
  const write = useWhWrite();
  const toast = useToast();
  const h = grn.header;
  const locations = useLocations(String(h.warehouseId));
  const locOptions = (locations.data ?? [])
    .filter((l) => l.isActive)
    .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }));
  const open = grn.lines.filter(
    (l) => Number(l.verifiedQuantity) < Number(l.baseActualQuantity ?? l.reportedActualQuantity),
  );
  const [rows, setRows] = useState<GridValue[]>(() =>
    open.map((l) => ({
      grnLineId: String(l.id),
      sku: String(l.customerSku),
      left: `${qty(Number(l.baseActualQuantity ?? l.reportedActualQuantity) - Number(l.verifiedQuantity))} ${d(l.baseUomCode)}`,
      verifiedPhysicalQuantity: String(
        Number(l.baseActualQuantity ?? l.reportedActualQuantity) - Number(l.verifiedQuantity),
      ),
      damagedQuantity: '0',
      heldQuantity: '0',
      quarantinedQuantity: '0',
      warehouseLocationId: String(l.warehouseLocationId ?? ''),
      batchLot: String(l.actualBatchLot ?? ''),
      productionDate: String(l.actualProductionDate ?? ''),
      expiryDate: String(l.actualExpiryDate ?? ''),
      originCountryCode: String(l.originCountryCode ?? ''),
      hsCode: String(l.hsCode ?? ''),
      palletReference: String(l.palletReference ?? ''),
    })),
  );
  const countries = useCountryOptions();
  const [split, setSplit] = useState(false);
  const blankPallet: GridValue = { grnLineId: '', palletCode: '', quantity: '', warehouseLocationId: '' };
  const [pallets, setPallets] = useState<GridValue[]>([blankPallet]);
  const [palletErr, setPalletErr] = useState<string>();
  const lineOptions = rows.map((r) => ({ value: String(r.grnLineId), label: `${r.sku} (${r.left})` }));
  const palletCols: GridCol[] = [
    { key: 'grnLineId', label: 'Line', kind: 'pick', options: lineOptions, required: true, width: '32%' },
    { key: 'palletCode', label: 'Pallet code', required: true },
    { key: 'quantity', label: 'Quantity', kind: 'number', required: true },
    { key: 'warehouseLocationId', label: 'Location', kind: 'pick', options: locOptions },
  ];
  const [post, setPost] = useState(can('stock_post'));
  const [errors, setErrors] = useState<Record<number, string>>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'sku', label: 'SKU', readOnly: true },
    { key: 'left', label: 'To verify', readOnly: true },
    { key: 'verifiedPhysicalQuantity', label: 'Counted', kind: 'number', required: true },
    { key: 'damagedQuantity', label: 'Damaged', kind: 'number' },
    { key: 'heldQuantity', label: 'Held', kind: 'number' },
    { key: 'quarantinedQuantity', label: 'Quarantine', kind: 'number' },
    { key: 'warehouseLocationId', label: 'Location', kind: 'pick', options: locOptions },
    { key: 'batchLot', label: 'Batch / lot' },
    { key: 'productionDate', label: 'Produced', kind: 'date' },
    { key: 'expiryDate', label: 'Expiry', kind: 'date' },
    ...originCols(countries),
    ...(split ? [] : [{ key: 'palletReference', label: 'Pallet', minWidth: '7rem' }]),
  ];
  const n = (r: GridValue, k: string) => Number(r[k] || 0);
  const submit = () => {
    const errs = checkLines(rows, cols, ['verifiedPhysicalQuantity']);
    rows.forEach((r, i) => {
      if (errs[i]) return;
      const eligible =
        n(r, 'verifiedPhysicalQuantity') -
        n(r, 'damagedQuantity') -
        n(r, 'heldQuantity') -
        n(r, 'quarantinedQuantity');
      if (eligible < 0) errs[i] = 'Damaged + held + quarantine cannot exceed the counted quantity.';
    });
    lineProblems(rows, errs, { production: 'productionDate', expiry: 'expiryDate' }, false);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const used = split ? pallets.filter((p) => p.grnLineId || p.palletCode || p.quantity) : [];
    setPalletErr(undefined);
    if (split) {
      const counted = Object.fromEntries(rows.map((r) => [r.grnLineId, n(r, 'verifiedPhysicalQuantity')]));
      const perLine = palletSplitProblems(
        counted,
        used.map((p): PalletSplit => ({
          grnLineId: String(p.grnLineId ?? ''),
          palletCode: String(p.palletCode ?? ''),
          quantity: String(p.quantity ?? ''),
        })),
      );
      const msg = Object.entries(perLine)
        .map(([id, m]) => `${rows.find((r) => r.grnLineId === id)?.sku ?? 'Line'}: ${m}`)
        .join(' ');
      if (msg) return setPalletErr(msg);
    }
    const palletsOf = (lineId: string) =>
      used
        .filter((p) => p.grnLineId === lineId)
        .map((p) => ({
          palletCode: String(p.palletCode ?? '')
            .trim()
            .toUpperCase(),
          quantity: Number(p.quantity),
          warehouseLocationId: p.warehouseLocationId || null,
          conditionCode: 'GOOD',
          palletType: 'Standard',
        }));
    write.mutate(
      {
        method: 'post',
        path: whPath('grns', h.id, '/verify-and-post'),
        body: {
          concurrencyStamp: h.concurrencyStamp,
          postStockImmediately: post,
          idempotencyKey: key,
          lines: rows.map((r) => ({
            grnLineId: r.grnLineId,
            verifiedPhysicalQuantity: n(r, 'verifiedPhysicalQuantity'),
            eligibleQuantity:
              n(r, 'verifiedPhysicalQuantity') -
              n(r, 'damagedQuantity') -
              n(r, 'heldQuantity') -
              n(r, 'quarantinedQuantity'),
            damagedQuantity: n(r, 'damagedQuantity'),
            heldQuantity: n(r, 'heldQuantity'),
            quarantinedQuantity: n(r, 'quarantinedQuantity'),
            warehouseLocationId: r.warehouseLocationId || null,
            batchLot: r.batchLot || null,
            productionDate: r.productionDate || null,
            expiryDate: r.expiryDate || null,
            originCountryCode: r.originCountryCode || null,
            hsCode: r.hsCode?.trim() || null,
            palletReference: split ? null : r.palletReference?.trim() || null,
            pallets: palletsOf(String(r.grnLineId)),
          })),
        },
      },
      {
        onSuccess: () => {
          toast({ title: post ? 'Receipt verified and stock posted' : 'Receipt verified' });
          onClose();
        },
      },
    );
  };
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Verify and post receipt"
      description="Count what physically arrived. Good stock becomes available; damaged, held and quarantined stock is kept apart."
      submitLabel={post ? 'Verify and post stock' : 'Verify'}
      pending={write.isPending}
      error={write.error}
      onSubmit={submit}
    >
      {rows.length === 0 ? (
        <p className="text-body-s text-fg-muted">Every line is already verified.</p>
      ) : (
        <LineGrid caption="Verification" cols={cols} rows={rows} errors={errors} onChange={setRows} />
      )}
      {rows.length ? (
        <div className="space-y-2">
          {CheckRow(
            'Split into pallets',
            split,
            setSplit,
            'Give each pallet its own code (LPN). The pallets of a line must add up to the counted quantity.',
          )}
          {split ? (
            <LineGrid
              caption="Pallets"
              cols={palletCols}
              rows={pallets}
              blank={blankPallet}
              onChange={setPallets}
            />
          ) : null}
          {palletErr ? (
            <p role="alert" className="text-body-s text-danger">
              {palletErr}
            </p>
          ) : null}
        </div>
      ) : null}
      {can('stock_post') ? (
        CheckRow(
          'Post to stock now',
          post,
          setPost,
          'Untick to verify only; stock is posted later by someone with posting rights.',
        )
      ) : (
        <p className="text-caption text-fg-muted">
          You can verify; posting to stock needs stock posting rights.
        </p>
      )}
    </DocDialog>
  );
}

/** POST /grns/{id}/allocations — match a GRN line to a product-list line (sets the stock owner). */
function AllocateDialog({ grn, onClose }: { grn: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const h = grn.header;
  const [lineId, setLineId] = useState('');
  const [plId, setPlId] = useState('');
  const [plLineId, setPlLineId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [problem, setProblem] = useState<string>();
  const register = useWhGet<Register<InboundRow>>(
    withQuery(`${WH}/inbound-register`, {
      warehouseId: String(h.warehouseId),
      customerId: h.customerId ? String(h.customerId) : undefined,
      page: '1',
      pageSize: '200',
    }),
  );
  const pl = useWhGet<Detail>(`${WH}/product-lists/${encodeURIComponent(plId)}`, !!plId);
  const line = grn.lines.find((l) => l.id === lineId);
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Match to a product list"
      description="Links received goods to the customer's expected goods. Over-allocation and cross-customer matches are refused."
      submitLabel="Match"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        if (!lineId || !plId || !plLineId || !(Number(quantity) > 0))
          return setProblem('Choose the GRN line, the product list and its line, and a quantity above zero.');
        write.mutate(
          {
            method: 'post',
            path: whPath('grns', h.id, '/allocations'),
            body: {
              concurrencyStamp: h.concurrencyStamp,
              grnLineId: lineId,
              productListId: plId,
              productListLineId: plLineId,
              allocatedSourceQuantity: Number(quantity),
              allocationType: 'MatchedToPl',
              customerId: pl.data?.header.customerId ?? null,
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Matched to product list' });
              onClose();
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <PickField
          label="GRN line"
          required
          options={grn.lines.map((l) => ({
            value: String(l.id),
            label: `${d(l.customerSku)} · ${qty(l.reportedActualQuantity)} ${d(l.sourceUomCode)}`,
          }))}
          value={lineId}
          onChange={(v) => {
            setLineId(v);
            const l = grn.lines.find((x) => x.id === v);
            if (l) setQuantity(String(l.reportedActualQuantity ?? ''));
          }}
        />
        <PickField
          searchable
          label="Product list"
          required
          options={distinctProductLists(
            (register.data?.items ?? []).filter((r) => r.productListId && r.receiptStatus !== 'Closed'),
          ).map((r) => ({
            value: String(r.productListId),
            label: `${d(r.plNumber)} · ${d(r.shipmentReference)}`,
          }))}
          value={plId}
          onChange={(v) => {
            setPlId(v);
            setPlLineId('');
          }}
        />
        <PickField
          label="Product list line"
          required
          placeholder={plId ? 'Choose…' : 'Choose a product list first'}
          options={(pl.data?.lines ?? [])
            .filter((l) => !line || l.customerSku === line.customerSku)
            .map((l) => ({
              value: String(l.id),
              label: `${d(l.customerSku)} · expected ${qty(l.expectedQuantity)} ${d(l.sourceUomCode)}`,
            }))}
          value={plLineId}
          onChange={setPlLineId}
        />
        <TextField
          label="Quantity"
          required
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </div>
    </DocDialog>
  );
}

/**
 * Putaway (POST /grns/{id}/putaway) and correction (POST /grns/{id}/correct) both act on a posted
 * receipt event; its id is only exposed on the GRN's stock movements.
 */
function ReceiptEventDialog({
  grn,
  mode,
  onClose,
}: {
  grn: Detail;
  mode: 'putaway' | 'correct';
  onClose: () => void;
}) {
  const write = useWhWrite();
  const toast = useToast();
  const h = grn.header;
  const { rows } = useGrnMovements(grn);
  const events = rows.filter((m) => m.movementType === 'VerifiedReceipt' && m.verificationEventId);
  const locations = useLocations(String(h.warehouseId));
  const [eventId, setEventId] = useState('');
  const [toLocationId, setTo] = useState('');
  const [quantity, setQuantity] = useState('');
  const [condition, setCondition] = useState('GOOD');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [problem, setProblem] = useState<string>();
  const [key] = useState(newIdempotencyKey);
  const m = events.find((e) => e.id === eventId);
  const sku = (x: Row) => d(grn.lines.find((l) => l.id === x.sourceLineId)?.customerSku);
  return (
    <DocDialog
      open
      onClose={onClose}
      title={mode === 'putaway' ? 'Put away received goods' : 'Correct a posted receipt'}
      description={
        mode === 'putaway'
          ? 'Move verified goods from receiving to a storage location.'
          : 'Adds a compensating stock movement. A negative change reduces stock; it can never take stock below zero.'
      }
      submitLabel={mode === 'putaway' ? 'Put away' : 'Post correction'}
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (!m) return setProblem('Choose the received goods.');
        const n = Number(quantity);
        if (mode === 'putaway') {
          if (!toLocationId || !(n > 0)) return setProblem('Choose a location and a quantity above zero.');
          write.mutate(
            {
              method: 'post',
              path: whPath('grns', h.id, '/putaway'),
              body: {
                concurrencyStamp: h.concurrencyStamp,
                verificationEventId: m.verificationEventId,
                fromLocationId: m.warehouseLocationId ?? null,
                toLocationId,
                quantity: n,
                conditionCode: condition,
                remarks: reason.trim() || null,
              },
            },
            {
              onSuccess: () => {
                toast({ title: 'Goods put away' });
                onClose();
              },
            },
          );
        } else {
          if (!Number.isFinite(n) || n === 0 || !reason.trim())
            return setProblem('Give a non-zero change and a reason.');
          write.mutate(
            {
              method: 'post',
              path: whPath('grns', h.id, '/correct'),
              body: {
                concurrencyStamp: h.concurrencyStamp,
                grnLineId: m.sourceLineId,
                originalVerificationEventId: m.verificationEventId,
                originalMovementId: m.id,
                quantityDelta: n,
                reason: reason.trim(),
                evidenceReference: evidence.trim() || null,
                reconcileJobExecution: false,
                idempotencyKey: key,
              },
            },
            {
              onSuccess: () => {
                toast({ title: 'Correction posted' });
                onClose();
              },
            },
          );
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <PickField
          label="Received goods"
          required
          placeholder={events.length ? 'Choose…' : 'No posted receipts yet'}
          options={events.map((e) => ({
            value: String(e.id),
            label: `${sku(e)} · ${qty(e.baseQuantityDelta)} ${d(e.baseUomCode)} · ${words(e.conditionCode)} · ${dt(e.effectiveTimestampUtc)}`,
          }))}
          value={eventId}
          onChange={setEventId}
        />
        <TextField
          label={mode === 'putaway' ? 'Quantity' : 'Change (+ or −)'}
          required
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        {mode === 'putaway' ? (
          <>
            <PickField
              searchable
              label="To location"
              required
              options={(locations.data ?? [])
                .filter((l) => l.isActive)
                .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
              value={toLocationId}
              onChange={setTo}
            />
            <PickField
              label="Condition"
              required
              options={conditionOptions}
              value={condition}
              onChange={setCondition}
            />
          </>
        ) : (
          <TextField
            label="Evidence reference"
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
          />
        )}
        <div className="sm:col-span-2">
          <TextareaField
            label={mode === 'putaway' ? 'Remarks' : 'Reason'}
            required={mode === 'correct'}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>
    </DocDialog>
  );
}
