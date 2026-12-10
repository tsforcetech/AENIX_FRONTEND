import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToast } from '@/shared/ui/Toast';
import { PickField } from '@/features/master-data/master-ui';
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
  useNames,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import { rememberDoc } from './recent';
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
import { CheckRow, DocDialog, conditionOptions } from './WhForms';
import {
  CUSTOMER,
  WAREHOUSE,
  WH,
  isoOrNull,
  qty,
  stockLabel,
  useAvailable,
  useLocations,
  useWhWrite,
  whPath,
  words,
  type AvailableStock,
  type Detail,
} from './wh-api';
import { PrintExportActions } from '@/features/documents/PrintButton';

const num = (r: GridValue, k: string) => Number(r[k] || 0);
const stockOptions = (rows: AvailableStock[] | undefined) =>
  (rows ?? [])
    .filter((s) => s.availableQuantity > 0)
    .map((s) => ({ value: s.stockIdentityId, label: stockLabel(s), keywords: s.customerSku }));

/** POST /transfers — move a customer's stock between two warehouses. */
export function TransferForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const [h, setH] = useState({
    stockOwnerCustomerId: '',
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    transferReason: '',
    plannedDispatchUtc: '',
    plannedReceiptUtc: '',
  });
  const [reserve, setReserve] = useState(true);
  const stock = useAvailable(
    { customerId: h.stockOwnerCustomerId || undefined, warehouseId: h.sourceWarehouseId || undefined },
    !!h.stockOwnerCustomerId && !!h.sourceWarehouseId,
  );
  const dest = useLocations(h.destinationWarehouseId);
  const blank: GridValue = { stockIdentityId: '', transferBaseQuantity: '', destinationLocationId: '' };
  const [rows, setRows] = useState<GridValue[]>([blank]);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const cols: GridCol[] = [
    {
      key: 'stockIdentityId',
      label: 'Stock',
      kind: 'pick',
      options: stockOptions(stock.data),
      required: true,
      width: '50%',
    },
    { key: 'transferBaseQuantity', label: 'Quantity', kind: 'number', required: true },
    {
      key: 'destinationLocationId',
      label: 'Put at',
      kind: 'pick',
      options: (dest.data ?? [])
        .filter((l) => l.isActive)
        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
    },
  ];
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open={open}
      onClose={onClose}
      title="New stock transfer"
      description="Moves a customer's stock to another warehouse. Stock leaves on dispatch and arrives on receipt."
      submitLabel="Create transfer"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (!h.stockOwnerCustomerId || !h.sourceWarehouseId || !h.destinationWarehouseId)
          return setProblem('Choose the customer and both warehouses.');
        if (h.sourceWarehouseId === h.destinationWarehouseId)
          return setProblem('The two warehouses must be different.');
        const errs = checkLines(rows, cols, ['transferBaseQuantity']);
        rows.forEach((r, i) => {
          const s = stock.data?.find((x) => x.stockIdentityId === r.stockIdentityId);
          if (!errs[i] && s && num(r, 'transferBaseQuantity') > s.availableQuantity)
            errs[i] = `Only ${qty(s.availableQuantity)} ${s.baseUomCode} is free.`;
        });
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${WH}/transfers`,
            body: {
              stockOwnerCustomerId: h.stockOwnerCustomerId,
              sourceWarehouseId: h.sourceWarehouseId,
              destinationWarehouseId: h.destinationWarehouseId,
              transferReason: h.transferReason.trim() || null,
              plannedDispatchUtc: isoOrNull(h.plannedDispatchUtc),
              plannedReceiptUtc: isoOrNull(h.plannedReceiptUtc),
              fleetTripId: null,
              reserveImmediately: reserve,
              lines: rows.map((r) => ({
                stockIdentityId: r.stockIdentityId,
                transferBaseQuantity: num(r, 'transferBaseQuantity'),
                destinationLocationId: r.destinationLocationId || null,
              })),
            },
          },
          {
            onSuccess: (r) => {
              const dd = r as unknown as Detail | undefined;
              toast({ title: 'Transfer created' });
              onClose();
              if (dd?.header?.id) {
                rememberDoc('transfers', dd.header.id, dd.header.transferNumber);
                void navigate({ to: '/ops/warehouse/transfers/$id', params: { id: dd.header.id } });
              }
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
          value={h.stockOwnerCustomerId}
          onChange={set('stockOwnerCustomerId')}
        />
        <LookupPick
          label="From warehouse"
          spec={WAREHOUSE}
          required
          value={h.sourceWarehouseId}
          onChange={set('sourceWarehouseId')}
        />
        <LookupPick
          label="To warehouse"
          spec={WAREHOUSE}
          required
          value={h.destinationWarehouseId}
          onChange={set('destinationWarehouseId')}
        />
        <TextField
          label="Leaves on"
          type="datetime-local"
          value={h.plannedDispatchUtc}
          onChange={(e) => set('plannedDispatchUtc')(e.target.value)}
        />
        <TextField
          label="Arrives on"
          type="datetime-local"
          value={h.plannedReceiptUtc}
          onChange={(e) => set('plannedReceiptUtc')(e.target.value)}
        />
        <TextField
          label="Reason"
          value={h.transferReason}
          onChange={(e) => set('transferReason')(e.target.value)}
        />
      </div>
      {!h.stockOwnerCustomerId || !h.sourceWarehouseId ? (
        <p className="text-body-s text-fg-muted">
          Choose the customer and the “from” warehouse to list free stock.
        </p>
      ) : null}
      <LineGrid
        caption="Stock to transfer"
        cols={cols}
        rows={rows}
        blank={blank}
        errors={errors}
        onChange={setRows}
      />
      {CheckRow('Reserve the stock now', reserve, setReserve, 'Stops anyone releasing it before it leaves.')}
    </DocDialog>
  );
}

/** Transfer — dispatch, receive, cancel. */
export function TransferPage() {
  const { id, q } = useDoc<Detail>('transfers', 'transferNumber');
  const can = useCan();
  const warehouses = useNames(WAREHOUSE);
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  const [qa, setQa] = useState<QueryAction>();
  const [receiving, setReceiving] = useState(false);
  return (
    <DocFrame q={q} what="Transfer">
      {(t) => {
        const h = t.header;
        const st = String(h.status);
        return (
          <>
            <PageHeader
              title={`Transfer ${d(h.transferNumber)}`}
              description={`${warehouses[String(h.sourceWarehouseId)] ?? 'From'} → ${warehouses[String(h.destinationWarehouseId)] ?? 'to'}`}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.transferNumber ?? 'Transfer') },
              ]}
              meta={<StatusBadge s={st} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.transferNumber ?? 'Transfer')} />
                  {can('transfer_manage') ? (
                    <div className="flex flex-wrap gap-2">
                      {['Draft', 'Reserved'].includes(st) ? (
                        <Button
                          onClick={() =>
                            setAction({
                              title: 'Dispatch transfer',
                              description: 'The stock leaves the source warehouse and is in transit.',
                              schema: 'DispatchTransferRequest',
                              include: ['actualDispatchUtc'],
                              extra: {
                                concurrencyStamp: h.concurrencyStamp,
                                idempotencyKey: newIdempotencyKey(),
                              },
                              path: whPath('transfers', id, '/dispatch'),
                              submitLabel: 'Dispatch',
                              done: 'Transfer dispatched',
                            })
                          }
                        >
                          Dispatch
                        </Button>
                      ) : null}
                      {['Dispatched', 'PartiallyReceived'].includes(st) ? (
                        <Button onClick={() => setReceiving(true)}>Receive</Button>
                      ) : null}
                      {['Draft', 'Reserved'].includes(st) ? (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setQa({
                              title: 'Cancel transfer',
                              description: 'Releases the reserved stock.',
                              path: whPath('transfers', id, '/cancel'),
                              query: { concurrencyStamp: h.concurrencyStamp },
                              reason: true,
                              danger: true,
                              confirmLabel: 'Cancel transfer',
                              done: 'Transfer cancelled',
                            })
                          }
                        >
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Reason', value: d(h.transferReason) },
                  { label: 'Planned', value: `${dt(h.plannedDispatchUtc)} → ${dt(h.plannedReceiptUtc)}` },
                  { label: 'Actual', value: `${dt(h.actualDispatchUtc)} → ${dt(h.actualReceiptUtc)}` },
                ]}
              />
            </Panel>
            <Panel title="Goods">
              <RowsTable
                caption="Transfer lines"
                rows={t.lines}
                columns={[
                  col('n', '#', (r) => d(r.lineNumber)),
                  col('b', 'Batch / serial', (r) => `${d(r.batchLot)} · ${d(r.serialNumber)}`),
                  col('c', 'Condition', (r) => words(r.sourceConditionCode), false),
                  col('q', 'Quantity', (r) => `${qty(r.transferBaseQuantity)} ${d(r.baseUomCode)}`),
                  col('s', 'Sent', (r) => qty(r.dispatchedBaseQuantity)),
                  col('r', 'Received', (r) => qty(r.receivedBaseQuantity)),
                ]}
              />
            </Panel>
            {receiving ? <ReceiveTransferDialog t={t} onClose={() => setReceiving(false)} /> : null}
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
            <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
          </>
        );
      }}
    </DocFrame>
  );
}

function ReceiveTransferDialog({ t, onClose }: { t: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const dest = useLocations(String(t.header.destinationWarehouseId));
  const [rows, setRows] = useState<GridValue[]>(() =>
    t.lines
      .map((l) => ({ l, left: Number(l.dispatchedBaseQuantity) - Number(l.receivedBaseQuantity) }))
      .filter((x) => x.left > 0)
      .map(({ l, left }) => ({
        transferLineId: String(l.id),
        line: `Line ${d(l.lineNumber)} ${l.batchLot ? `· ${String(l.batchLot)}` : ''}`,
        transit: `${qty(left)} ${d(l.baseUomCode)}`,
        receivedBaseQuantity: String(left),
        destinationConditionCode: 'GOOD',
        destinationLocationId: String(l.destinationLocationId ?? ''),
      })),
  );
  const [errors, setErrors] = useState<Record<number, string>>();
  const [key] = useState(newIdempotencyKey);
  const cols: GridCol[] = [
    { key: 'line', label: 'Goods', readOnly: true },
    { key: 'transit', label: 'In transit', readOnly: true },
    { key: 'receivedBaseQuantity', label: 'Received', kind: 'number', required: true },
    {
      key: 'destinationConditionCode',
      label: 'Condition',
      kind: 'pick',
      options: conditionOptions,
      required: true,
    },
    {
      key: 'destinationLocationId',
      label: 'Location',
      kind: 'pick',
      options: (dest.data ?? [])
        .filter((l) => l.isActive)
        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
    },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Receive transfer"
      description="Adds the goods to the destination warehouse's stock."
      submitLabel="Receive"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols, ['receivedBaseQuantity']);
        setErrors(errs);
        if (Object.keys(errs).length || !rows.length) return;
        write.mutate(
          {
            method: 'post',
            path: whPath('transfers', t.header.id, '/receive'),
            body: {
              concurrencyStamp: t.header.concurrencyStamp,
              idempotencyKey: key,
              lines: rows.map((r) => ({
                transferLineId: r.transferLineId,
                receivedBaseQuantity: num(r, 'receivedBaseQuantity'),
                destinationConditionCode: r.destinationConditionCode,
                destinationLocationId: r.destinationLocationId || null,
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Transfer received' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid caption="Receive" cols={cols} rows={rows} errors={errors} onChange={setRows} />
    </DocDialog>
  );
}

/** Stock count — POST /stock-counts (snapshot), record, review, then adjustments for variances. */
export function StockCountPage() {
  const { id, q } = useDoc<Detail>('stock-counts', 'countNumber');
  const can = useCan();
  const warehouses = useNames(WAREHOUSE);
  const write = useWhWrite();
  const [qa, setQa] = useState<QueryAction>();
  const [action, setAction] = useState<ActionSpec>();
  const [recording, setRecording] = useState(false);
  return (
    <DocFrame q={q} what="Stock count">
      {(c) => {
        const h = c.header;
        const st = String(h.status);
        return (
          <>
            <PageHeader
              title={`Count ${d(h.countNumber)}`}
              description={warehouses[String(h.warehouseId)] ?? undefined}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.countNumber ?? 'Count') },
              ]}
              meta={<StatusBadge s={st} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.countNumber ?? 'Count')} />
                  {can('count_manage') ? (
                    <div className="flex flex-wrap gap-2">
                      {st !== 'Reviewed' ? (
                        <Button onClick={() => setRecording(true)}>Enter counts</Button>
                      ) : null}
                      {st === 'Counted' ? (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setQa({
                              title: 'Review count',
                              description:
                                'Locks the count. Variances can then be adjusted (by someone else approving).',
                              path: whPath('stock-counts', id, '/review'),
                              query: { concurrencyStamp: h.concurrencyStamp },
                              confirmLabel: 'Mark reviewed',
                              done: 'Count reviewed',
                            })
                          }
                        >
                          Review
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Snapshot taken', value: dt(h.snapshotTimestampUtc) },
                  { label: 'Reviewed', value: dt(h.reviewedAtUtc) },
                  { label: 'Lines', value: String(c.lines.length) },
                ]}
              />
            </Panel>
            <Panel title="Count sheet">
              <RowsTable
                caption="Count lines"
                rows={c.lines}
                columns={[
                  col('c', 'Condition', (r) => words(r.conditionCode)),
                  col('b', 'Batch / serial', (r) => `${d(r.batchLot)} · ${d(r.serialNumber)}`, false),
                  col('e', 'Expected', (r) => qty(r.reconciledExpectedQuantity)),
                  col('a', 'Counted', (r) => qty(r.recountQuantity ?? r.actualCountedQuantity)),
                  col('v', 'Variance', (r) =>
                    r.varianceQuantity == null ? (
                      '—'
                    ) : (
                      <span className={Number(r.varianceQuantity) ? 'font-semibold text-danger' : ''}>
                        {qty(r.varianceQuantity)}
                      </span>
                    ),
                  ),
                  col('x', '', (r) =>
                    st === 'Reviewed' && Number(r.varianceQuantity) && can('adjustment_prepare') ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setAction({
                            title: 'Prepare stock adjustment',
                            description:
                              'Brings book stock in line with the count. Another person must approve and post it.',
                            schema: 'PrepareStockAdjustmentRequest',
                            include: ['quantityDelta', 'reason', 'evidenceReference'],
                            required: ['quantityDelta', 'reason'],
                            initial: { quantityDelta: r.varianceQuantity },
                            extra: {
                              stockIdentityId: r.stockIdentityId,
                              sourceCountId: id,
                              sourceCountLineId: r.id,
                              businessEventKey: null,
                            },
                            path: `${WH}/stock-adjustments`,
                            submitLabel: 'Prepare adjustment',
                            done: 'Adjustment prepared',
                            onDone: (res) => {
                              if (typeof res?.id === 'string')
                                rememberDoc('stock-adjustments', res.id, res.adjustmentNumber);
                            },
                          })
                        }
                      >
                        Adjust
                      </Button>
                    ) : null,
                  ),
                ]}
              />
            </Panel>
            {recording ? <RecordCountDialog c={c} onClose={() => setRecording(false)} /> : null}
            <QueryActionDialog action={qa} onClose={() => setQa(undefined)} />
            <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
          </>
        );
      }}
    </DocFrame>
  );
}

function RecordCountDialog({ c, onClose }: { c: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const [rows, setRows] = useState<GridValue[]>(() =>
    c.lines.map((l) => ({
      countLineId: String(l.id),
      what: `${words(l.conditionCode)} ${l.batchLot ? `· ${String(l.batchLot)}` : ''}`,
      countedQuantity: l.actualCountedQuantity == null ? '' : String(l.actualCountedQuantity),
      evidenceReference: String(l.evidenceReference ?? ''),
    })),
  );
  const [recount, setRecount] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>();
  const cols: GridCol[] = [
    { key: 'what', label: 'Stock', readOnly: true },
    { key: 'countedQuantity', label: 'Counted', kind: 'number' },
    { key: 'evidenceReference', label: 'Evidence' },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Enter counts"
      description="Count blind — expected quantities are hidden here on purpose. Leave a line blank if it is not counted yet."
      submitLabel="Save counts"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols);
        rows.forEach((r, i) => {
          if (!errs[i] && r.countedQuantity !== '' && num(r, 'countedQuantity') < 0)
            errs[i] = 'A count cannot be negative.';
        });
        setErrors(errs);
        const todo = rows.filter((r) => (r.countedQuantity ?? '').trim() !== '');
        if (Object.keys(errs).length || !todo.length) return;
        write.mutate(
          {
            method: 'post',
            path: whPath('stock-counts', c.header.id, '/record'),
            body: {
              concurrencyStamp: c.header.concurrencyStamp,
              lines: todo.map((r) => ({
                countLineId: r.countLineId,
                countedQuantity: num(r, 'countedQuantity'),
                isRecount: recount,
                evidenceReference: r.evidenceReference || null,
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Counts saved' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid caption="Counts" cols={cols} rows={rows} fixed errors={errors} onChange={setRows} />
      {CheckRow('This is a recount', recount, setRecount)}
    </DocDialog>
  );
}

/** Stock adjustment — approve and post (never by the person who prepared it). */
export function AdjustmentPage() {
  const { id, q } = useDoc<Row>('stock-adjustments', 'adjustmentNumber');
  const can = useCan();
  const write = useWhWrite();
  const [action, setAction] = useState<ActionSpec>();
  return (
    <DocFrame q={q} what="Stock adjustment">
      {(a) => (
        <>
          <PageHeader
            title={`Adjustment ${d(a.adjustmentNumber)}`}
            crumbs={[
              { label: 'Warehouse', to: '/ops/warehouse' },
              { label: String(a.adjustmentNumber ?? 'Adjustment') },
            ]}
            meta={<StatusBadge s={a.status} />}
            actions={
              <div className="flex flex-wrap gap-2">
                <PrintExportActions sourceLabel={String(a.adjustmentNumber ?? 'Adjustment')} />
                {a.status !== 'Posted' && can('adjustment_approve') ? (
                  <Button
                    onClick={() =>
                      setAction({
                        title: 'Approve and post adjustment',
                        description:
                          'Changes book stock. You cannot approve an adjustment you prepared, and stock can never go below zero.',
                        schema: 'ApprovePostAdjustmentRequest',
                        include: ['postImmediately'],
                        initial: { postImmediately: true },
                        extra: { concurrencyStamp: a.concurrencyStamp },
                        path: whPath('stock-adjustments', id, '/approve-and-post'),
                        submitLabel: 'Approve',
                        done: 'Adjustment approved',
                      })
                    }
                  >
                    Approve &amp; post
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
                  label: 'Change',
                  value: `${Number(a.quantityDelta) > 0 ? '+' : ''}${qty(a.quantityDelta)} ${d(a.baseUomCode)}`,
                },
                { label: 'Condition', value: words(a.conditionCode) },
                { label: 'Batch / serial', value: `${d(a.batchLot)} · ${d(a.serialNumber)}` },
                { label: 'Reason', value: d(a.reason) },
                { label: 'Evidence', value: d(a.evidenceReference) },
                {
                  label: 'From count',
                  value: a.sourceCountId ? (
                    <Link
                      to="/ops/warehouse/stock-counts/$id"
                      params={{ id: String(a.sourceCountId) }}
                      className="text-brand underline"
                    >
                      Open count
                    </Link>
                  ) : (
                    '—'
                  ),
                },
                { label: 'Approved', value: dt(a.approvedAtUtc) },
                { label: 'Posted', value: dt(a.postedAtUtc) },
              ]}
            />
          </Panel>
          <ActionDialog action={action} onClose={() => setAction(undefined)} write={write} />
        </>
      )}
    </DocFrame>
  );
}

/** Manual adjustment (no count) — needs evidence. */
export function AdjustmentForm({
  open,
  onClose,
  warehouseId,
  customerId,
}: {
  open: boolean;
  onClose: () => void;
  warehouseId: string;
  customerId: string;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const [wh, setWh] = useState(warehouseId);
  const [cu, setCu] = useState(customerId);
  const stock = useAvailable({ warehouseId: wh || undefined, customerId: cu || undefined }, !!wh);
  const [f, setF] = useState({ stockIdentityId: '', quantityDelta: '', reason: '', evidenceReference: '' });
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <DocDialog
      open={open}
      onClose={onClose}
      title="Prepare stock adjustment"
      description="For write-offs and found stock outside a count. Needs evidence and a second person to approve."
      submitLabel="Prepare adjustment"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        const n = Number(f.quantityDelta);
        if (
          !f.stockIdentityId ||
          !Number.isFinite(n) ||
          n === 0 ||
          !f.reason.trim() ||
          !f.evidenceReference.trim()
        )
          return setProblem('Choose the stock, a non-zero change, a reason and the evidence reference.');
        write.mutate(
          {
            method: 'post',
            path: `${WH}/stock-adjustments`,
            body: {
              stockIdentityId: f.stockIdentityId,
              quantityDelta: n,
              reason: f.reason.trim(),
              evidenceReference: f.evidenceReference.trim(),
              sourceCountId: null,
              sourceCountLineId: null,
              businessEventKey: null,
            },
          },
          {
            onSuccess: (r) => {
              toast({ title: 'Adjustment prepared' });
              onClose();
              if (typeof r?.id === 'string') {
                rememberDoc('stock-adjustments', r.id, r.adjustmentNumber);
                void navigate({ to: '/ops/warehouse/stock-adjustments/$id', params: { id: r.id } });
              }
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <LookupPick label="Warehouse" spec={WAREHOUSE} required value={wh} onChange={setWh} />
        <LookupPick label="Customer" spec={CUSTOMER} value={cu} onChange={setCu} allLabel="All customers" />
        <div className="sm:col-span-2">
          <PickField
            searchable
            label="Stock"
            required
            options={(stock.data ?? []).map((s) => ({ value: s.stockIdentityId, label: stockLabel(s) }))}
            value={f.stockIdentityId}
            onChange={set('stockIdentityId')}
            placeholder={wh ? 'Type a SKU…' : 'Choose the warehouse first'}
          />
        </div>
        <TextField
          label="Change (+ found / − missing)"
          required
          inputMode="decimal"
          value={f.quantityDelta}
          onChange={(e) => set('quantityDelta')(e.target.value)}
        />
        <TextField
          label="Evidence reference"
          required
          value={f.evidenceReference}
          onChange={(e) => set('evidenceReference')(e.target.value)}
        />
        <div className="sm:col-span-2">
          <TextareaField
            label="Reason"
            required
            rows={2}
            value={f.reason}
            onChange={(e) => set('reason')(e.target.value)}
          />
        </div>
      </div>
    </DocDialog>
  );
}

/** Customer return — verify and post into stock. */
export function ReturnPage() {
  const { q } = useDoc<Detail>('returns', 'returnNumber');
  const can = useCan();
  const [verifying, setVerifying] = useState(false);
  return (
    <DocFrame q={q} what="Return">
      {(r) => {
        const h = r.header;
        return (
          <>
            <PageHeader
              title={`Return ${d(h.returnNumber)}`}
              crumbs={[
                { label: 'Warehouse', to: '/ops/warehouse' },
                { label: String(h.returnNumber ?? 'Return') },
              ]}
              meta={<StatusBadge s={h.verificationStatus} />}
              actions={
                <div className="flex flex-wrap gap-2">
                  <PrintExportActions sourceLabel={String(h.returnNumber ?? 'Return')} />
                  {h.verificationStatus !== 'VerifiedPosted' && can('return_manage') ? (
                    <Button onClick={() => setVerifying(true)}>Verify &amp; post</Button>
                  ) : null}
                </div>
              }
            />
            <Panel title="Details">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Type', value: words(h.returnType) },
                  { label: 'Reason', value: d(h.reason) },
                  { label: 'Returned by', value: d(h.returningParty) },
                  { label: 'Evidence', value: d(h.evidenceReference) },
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
            <Panel title="Goods">
              <RowsTable
                caption="Return lines"
                rows={r.lines}
                columns={[
                  col('q', 'Returned', (x) => `${qty(x.returnedBaseQuantity)} ${d(x.baseUomCode)}`),
                  col(
                    'c',
                    'Condition reported → verified',
                    (x) =>
                      `${words(x.reportedConditionCode)} → ${x.verifiedConditionCode ? words(x.verifiedConditionCode) : '—'}`,
                  ),
                  col('v', 'In stock', (x) => qty(x.verifiedBaseQuantity)),
                  col('s', 'Status', (x) => <StatusBadge s={x.lineStatus} />),
                ]}
              />
            </Panel>
            {verifying ? <VerifyReturnDialog r={r} onClose={() => setVerifying(false)} /> : null}
          </>
        );
      }}
    </DocFrame>
  );
}

function VerifyReturnDialog({ r, onClose }: { r: Detail; onClose: () => void }) {
  const write = useWhWrite();
  const toast = useToast();
  const locations = useLocations(String(r.header.destinationWarehouseId));
  const [rows, setRows] = useState<GridValue[]>(() =>
    r.lines
      .filter((l) => l.lineStatus !== 'VerifiedPosted')
      .map((l) => ({
        returnLineId: String(l.id),
        what: `${qty(l.returnedBaseQuantity)} ${d(l.baseUomCode)} · reported ${words(l.reportedConditionCode)}`,
        verifiedQuantity: String(Number(l.returnedBaseQuantity) - Number(l.verifiedBaseQuantity ?? 0)),
        verifiedConditionCode: String(l.reportedConditionCode ?? 'GOOD'),
        warehouseLocationId: String(l.warehouseLocationId ?? ''),
      })),
  );
  const [evidence, setEvidence] = useState(String(r.header.evidenceReference ?? ''));
  const [errors, setErrors] = useState<Record<number, string>>();
  const cols: GridCol[] = [
    { key: 'what', label: 'Returned', readOnly: true },
    { key: 'verifiedQuantity', label: 'Accepted', kind: 'number', required: true },
    {
      key: 'verifiedConditionCode',
      label: 'Condition',
      kind: 'pick',
      options: conditionOptions,
      required: true,
    },
    {
      key: 'warehouseLocationId',
      label: 'Location',
      kind: 'pick',
      options: (locations.data ?? [])
        .filter((l) => l.isActive)
        .map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` })),
    },
  ];
  return (
    <DocDialog
      open
      onClose={onClose}
      title="Verify and post return"
      description="Inspect the goods. Good stock becomes available again; other conditions stay restricted."
      submitLabel="Verify and post"
      pending={write.isPending}
      error={write.error}
      onSubmit={() => {
        const errs = checkLines(rows, cols, ['verifiedQuantity']);
        setErrors(errs);
        if (Object.keys(errs).length || !rows.length) return;
        write.mutate(
          {
            method: 'post',
            path: whPath('returns', r.header.id, '/verify-and-post'),
            body: {
              concurrencyStamp: r.header.concurrencyStamp,
              evidenceReference: evidence.trim() || null,
              lines: rows.map((x) => ({
                returnLineId: x.returnLineId,
                verifiedConditionCode: x.verifiedConditionCode,
                warehouseLocationId: x.warehouseLocationId || null,
                verifiedQuantity: num(x, 'verifiedQuantity'),
              })),
            },
          },
          {
            onSuccess: () => {
              toast({ title: 'Return posted to stock' });
              onClose();
            },
          },
        );
      }}
    >
      <LineGrid
        caption="Return inspection"
        cols={cols}
        rows={rows}
        fixed
        errors={errors}
        onChange={setRows}
      />
      <TextField label="Evidence reference" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
    </DocDialog>
  );
}
