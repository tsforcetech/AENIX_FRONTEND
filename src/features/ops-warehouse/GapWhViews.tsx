import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { DescriptionList } from '@/shared/ui/DescriptionList';
import { Dialog } from '@/shared/ui/Dialog';
import { SelectField, TextField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { d, dt, type Row } from '@/features/ops-shared/ops-ui';
import { CheckRow } from './WhForms';
import { DataTable } from '@/shared/ui/DataTable';
import { Panel, RowsTable, StatusBadge, col } from './WhCommon';
import { CUSTOMER, VENDOR, WAREHOUSE, WH, qty, useWhGet, useWhWrite, words } from './wh-api';
import {
  DEFAULT_DIMENSION,
  jsonListCount,
  outputReadPath,
  outputsListPath,
  reconstructBody,
  reconstructProblems,
  snapshotEntries,
  vendorViewPath,
  type CustomerDeliveryOutput,
  type CustomerGrnOutput,
  type OccupancyReconstruction,
  type OutputKind,
  type OutputSummary,
  type ReconstructForm,
  type VendorSafeReleaseOrder,
} from './gap-wh-logic';

/**
 * Saved customer output (customer GRN or delivery confirmation). The id comes from the generate
 * response; the record shown is read back from the server (GET customer-outputs / delivery-outputs).
 * Until the read-back arrives the generate response is shown.
 */
export function OutputDialog({
  kind,
  output,
  onClose,
}: {
  kind: OutputKind;
  output?: Row;
  onClose: () => void;
}) {
  const id = output?.id ? String(output.id) : '';
  const q = useWhGet<CustomerGrnOutput & CustomerDeliveryOutput>(
    outputReadPath(kind, id, output?.retrievalPath),
    !!id,
  );
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);
  const o = (q.data ?? output) as (CustomerGrnOutput & CustomerDeliveryOutput) | undefined;
  const title = kind === 'customer-grn' ? 'Customer GRN' : 'Delivery confirmation';
  const entries = snapshotEntries(o?.payloadSnapshotJson);
  return (
    <Dialog open={!!output} onClose={onClose} title={title}>
      {o ? (
        <div className="space-y-4 text-body-s">
          <p role="status" className="text-caption text-fg-muted">
            {q.data
              ? 'Saved copy read back from the server.'
              : q.error
                ? 'Showing the generated copy; the saved copy could not be read.'
                : 'Loading the saved copy…'}
          </p>
          {q.error ? <ErrorNote error={q.error} /> : null}
          <DescriptionList
            items={[
              {
                label: 'Number',
                value: d(kind === 'customer-grn' ? o.customerGrnNumber : o.deliveryConfirmationNumber),
              },
              { label: 'Output version', value: d(o.outputVersion) },
              ...(kind === 'customer-grn' ? [{ label: 'GRN version', value: d(o.grnVersion) }] : []),
              { label: 'Customer', value: customers[String(o.customerId)] ?? d(o.customerId) },
              { label: 'Warehouse', value: warehouses[String(o.warehouseId)] ?? d(o.warehouseId) },
              { label: 'Generated', value: dt(o.generatedAtUtc) },
              {
                label: 'PDF',
                value: o.pdfRenderingStatus ? (
                  <StatusBadge s={o.pdfRenderingStatus} />
                ) : (
                  'Preview only — printable copy comes with document templates.'
                ),
              },
              ...(kind === 'customer-grn'
                ? [
                    {
                      label: 'Verification events · movements',
                      value: `${jsonListCount(o.verificationEventIdsJson) ?? '—'} · ${jsonListCount(o.movementIdsJson) ?? '—'}`,
                    },
                  ]
                : []),
            ]}
          />
          <section aria-label="Frozen content">
            <h3 className="mb-2 text-body-s font-semibold">Frozen content</h3>
            {entries === null ? (
              <p className="text-fg-muted">The saved content could not be read.</p>
            ) : entries.length ? (
              <DescriptionList items={entries} />
            ) : (
              <p className="text-fg-muted">No content snapshot on this output.</p>
            )}
          </section>
          {kind === 'delivery' ? <Badge tone="info">Ready to share with the customer</Badge> : null}
          <div>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

/**
 * C4: the outputs already saved for one GRN or POD (newest data from the server, never generated here). A row
 * reopens the saved copy through its retrieval path. The stored copy is JSON, so no PDF download is offered.
 */
export function OutputsPanel({
  kind,
  sourceId,
  onOpen,
}: {
  kind: OutputKind;
  sourceId: string;
  onOpen: (o: OutputSummary) => void;
}) {
  const q = useWhGet<OutputSummary[]>(outputsListPath(kind, sourceId), !!sourceId);
  const what = kind === 'customer-grn' ? 'customer GRN' : 'delivery confirmation';
  return (
    <Panel title="Outputs">
      <p className="mb-2 text-caption text-fg-muted">
        Every saved {what}. Opening one reads the saved copy; it does not create a new one.
      </p>
      {q.error ? <ErrorNote error={q.error} /> : null}
      <DataTable<Row>
        caption={kind === 'customer-grn' ? 'Customer GRN outputs' : 'Delivery confirmation outputs'}
        emptyTitle="No generated outputs"
        rows={q.error ? [] : (q.data as unknown as Row[] | undefined)}
        loading={!q.error && q.isPending}
        rowKey={(r) => String(r.id)}
        columns={[
          col('n', 'Number', (r) => <span className="font-medium">{d(r.documentNumber)}</span>),
          col('v', 'Version', (r) => d(r.outputVersion)),
          ...(kind === 'customer-grn' ? [col('sv', 'GRN version', (r) => d(r.grnVersion), false)] : []),
          col('f', 'File', (r) => d(r.fileName), false),
          col('g', 'Generated', (r) => dt(r.generatedAtUtc)),
          col('t', 'Type', (r) => words(r.documentType), false),
          col('ct', 'Content type', (r) => d(r.contentType), false),
          col('p', 'PDF', (r) => <StatusBadge s={r.pdfRenderingStatus} />, false),
          col('a', 'Open', (r) => (
            <Button
              size="sm"
              variant="secondary"
              aria-label={`Open ${d(r.documentNumber)} version ${d(r.outputVersion)}`}
              onClick={() => onOpen(r as unknown as OutputSummary)}
            >
              Open
            </Button>
          )),
        ]}
      />
    </Panel>
  );
}

/** What the warehouse vendor sees of a release order (VendorSafeReleaseOrderDto): no prices or terms. */
export function VendorViewDialog({
  open,
  releaseId,
  vendorId,
  onClose,
}: {
  open: boolean;
  releaseId: string;
  vendorId?: string | null;
  onClose: () => void;
}) {
  const q = useWhGet<VendorSafeReleaseOrder>(vendorViewPath(releaseId, vendorId), open && !!releaseId);
  const vendors = useNames(VENDOR);
  const v = q.data;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Vendor view"
      description="Exactly what the warehouse vendor is shown for this release: no prices or customer terms."
      size="lg"
    >
      {q.error ? <ErrorNote error={q.error} /> : null}
      {!v && !q.error ? <StatusMessage kind="loading" title="Loading vendor view…" /> : null}
      {v ? (
        <div className="space-y-4">
          <DescriptionList
            columns={2}
            items={[
              { label: 'Release', value: d(v.releaseNumber) },
              { label: 'Status', value: <StatusBadge s={v.status} /> },
              {
                label: 'Vendor',
                value: v.operatorVendorId ? (vendors[v.operatorVendorId] ?? 'Assigned vendor') : '—',
              },
              { label: 'Planned release', value: dt(v.plannedReleaseDateUtc) },
              { label: 'Deliver to', value: d(v.deliveryDestination) },
              { label: 'Recipient', value: d(v.recipientName) },
              { label: 'Instructions', value: d(v.deliveryInstructions) },
            ]}
          />
          <RowsTable
            caption="Vendor release lines"
            empty="No lines"
            rows={v.lines as unknown as Row[]}
            columns={[
              col('n', '#', (r) => d(r.lineNumber)),
              col('sku', 'SKU', (r) => d(r.customerSku)),
              col('b', 'Batch / expiry', (r) => `${d(r.batchLot)} · ${d(r.expiryDate)}`, false),
              col('s', 'Serial', (r) => d(r.serialNumber), false),
              col('q', 'To release', (r) => `${qty(r.approvedReleaseQuantity)} ${d(r.baseUomCode)}`),
              col('e', 'Evidence needed', (r) => d(r.requiredEvidence), false),
            ]}
          />
        </div>
      ) : null}
    </Dialog>
  );
}

/**
 * Rebuild daily occupancy from stock movements (POST /occupancy/reconstruct, needs usage_view).
 * Preview is the default (persistSnapshots: false, the contract default) and saves nothing; saving
 * overwrites the stored daily snapshots for the period and asks a second time first.
 */
export function ReconstructOccupancyDialog({
  open,
  onClose,
  warehouseId,
  customerId,
  fromDate,
  toDate,
  dimensions,
}: {
  open: boolean;
  onClose: () => void;
  warehouseId: string;
  customerId: string;
  fromDate: string;
  toDate: string;
  dimensions: string[];
}) {
  const write = useWhWrite();
  const toast = useToast();
  const [f, setF] = useState<ReconstructForm>({
    warehouseId,
    customerId,
    fromDate,
    toDate,
    measurementDimension: DEFAULT_DIMENSION,
    persistSnapshots: false,
  });
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<OccupancyReconstruction>();
  const [shown, setShown] = useState<string[]>([]);
  const problems = reconstructProblems(f);
  const dims = Array.from(new Set([DEFAULT_DIMENSION, ...dimensions.filter(Boolean)]));
  const close = () => {
    write.reset();
    setConfirming(false);
    setResult(undefined);
    setShown([]);
    onClose();
  };
  const send = () => {
    write.mutate(
      { method: 'post', path: `${WH}/occupancy/reconstruct`, body: reconstructBody(f) },
      {
        onSuccess: (r) => {
          setConfirming(false);
          setResult(r as unknown as OccupancyReconstruction);
          toast({ title: f.persistSnapshots ? 'Occupancy snapshots saved' : 'Occupancy preview ready' });
        },
      },
    );
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Rebuild occupancy"
      description="Replays the stock movements of the period day by day to work out opening, in, out, closing and billable occupancy. Preview saves nothing."
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setShown(problems);
          if (problems.length) return;
          if (f.persistSnapshots && !confirming) {
            setConfirming(true);
            return;
          }
          send();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            value={f.customerId}
            allLabel="All customers"
            onChange={(v) => setF({ ...f, customerId: v })}
          />
          <SelectField
            label="Measured by"
            value={f.measurementDimension}
            onChange={(e) => setF({ ...f, measurementDimension: e.target.value })}
            options={dims.map((x) => ({ value: x, label: words(x) }))}
          />
          <TextField
            label="From"
            type="date"
            required
            value={f.fromDate}
            onChange={(e) => setF({ ...f, fromDate: e.target.value })}
          />
          <TextField
            label="To"
            type="date"
            required
            value={f.toDate}
            onChange={(e) => setF({ ...f, toDate: e.target.value })}
          />
        </div>
        {CheckRow(
          'Save as daily snapshots',
          f.persistSnapshots,
          (b) => {
            setConfirming(false);
            setF({ ...f, persistSnapshots: b });
          },
          'Off = preview only. On = overwrite the stored daily occupancy for this period, which storage billing reads.',
        )}
        {shown.length ? (
          <ul role="alert" className="list-disc pl-6 text-body-s text-danger">
            {shown.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
        {confirming ? (
          <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-s">
            This replaces the saved daily occupancy for {f.fromDate} → {f.toDate}. Storage charges already
            confirmed are not changed. Press “Save snapshots” again to go ahead.
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={write.isPending} variant={f.persistSnapshots ? 'danger' : 'primary'}>
            {f.persistSnapshots ? 'Save snapshots' : 'Preview'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Close
          </Button>
        </div>
      </form>
      {result ? <ReconstructionResult r={result} saved={f.persistSnapshots} /> : null}
    </Dialog>
  );
}

function ReconstructionResult({ r, saved }: { r: OccupancyReconstruction; saved: boolean }) {
  const customers = useNames(CUSTOMER);
  return (
    <section aria-label="Reconstruction result" className="mt-5 space-y-3">
      <p role="status" className="text-body-s">
        {saved ? 'Saved' : 'Preview'}: {r.dailyPoints.length} day(s), {r.segments.length} segment(s),{' '}
        {words(r.measurementDimension)}.
      </p>
      {r.limitations.length ? (
        <ul className="list-disc rounded-lg border border-warning/40 bg-warning/10 p-3 pl-8 text-body-s">
          {r.limitations.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      ) : null}
      <RowsTable
        caption="Reconstructed daily occupancy"
        empty="No stock in this period"
        rows={r.dailyPoints as unknown as Row[]}
        columns={[
          col('d', 'Day', (p) => d(p.businessDate)),
          col('c', 'Customer', (p) => customers[String(p.customerId)] ?? '—', false),
          col('o', 'Opening', (p) => qty(p.openingPhysical)),
          col('i', 'In · out', (p) => `${qty(p.increase)} · ${qty(p.decrease)}`),
          col('cl', 'Closing', (p) => `${qty(p.closingPhysical)} ${d(p.uomCode)}`),
          col('b', 'Billable', (p) => qty(p.billableUsage)),
          col('h', 'Held · damaged', (p) => `${qty(p.heldUsage)} · ${qty(p.damagedUsage)}`, false),
        ]}
      />
    </section>
  );
}
