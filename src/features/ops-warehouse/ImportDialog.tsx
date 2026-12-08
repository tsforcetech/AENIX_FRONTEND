import { useNavigate } from '@tanstack/react-router';
import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote, PickField } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { d, newIdempotencyKey, type Row } from '@/features/ops-shared/ops-ui';
import { rememberDoc } from './recent';
import { CheckRow } from './WhForms';
import { RowsTable, col, useCan } from './WhCommon';
import { CUSTOMER, WAREHOUSE, WH, isoOrNull, qty, useWhWrite, words } from './wh-api';

/**
 * OP010.03 / .05 / .11 / .16 — spreadsheet imports. Source (6b001de): WarehouseEndpoints.cs E:326-370
 * (POST /imports/stage, /{id}/validate, /{id}/confirm) and E:670-735 (/outbound-imports/…).
 * Stage → review rows (errors, warnings, new SKUs) → confirm, which creates the PL, GRN, outbound
 * request or POD. Nothing is created until confirm. XLSX max 5 MB; macros and formulas are refused.
 */
export type ImportKind = 'ProductList' | 'GRN' | 'OutboundRequest' | 'POD';

const KIND: Record<ImportKind, { label: string; group: 'imports' | 'outbound-imports'; perm: string }> = {
  ProductList: { label: 'Product list', group: 'imports', perm: 'pl_import' },
  GRN: { label: 'Goods receipt (GRN)', group: 'imports', perm: 'grn_import' },
  OutboundRequest: { label: 'Outbound request', group: 'outbound-imports', perm: 'outbound_import' },
  POD: { label: 'Proof of delivery (POD)', group: 'outbound-imports', perm: 'pod_manage' },
};

const MAX_BYTES = 5 * 1024 * 1024;

interface Batch {
  batch: Row & { id: string; concurrencyStamp: string };
  rows: Row[];
}

/** errorsJson / warningsJson are JSON strings (array of strings or of `{ message }`). */
function messages(v: unknown): string[] {
  if (typeof v !== 'string' || !v) return [];
  try {
    const x = JSON.parse(v) as unknown;
    const list = Array.isArray(x) ? x : [x];
    return list
      .map((m) =>
        typeof m === 'string'
          ? m
          : m && typeof m === 'object'
            ? String((m as Row).message ?? (m as Row).code ?? JSON.stringify(m))
            : String(m),
      )
      .filter(Boolean);
  } catch {
    return [v];
  }
}

function readFile(file: File): Promise<{ format: 'XLSX' | 'CSV'; content: string }> {
  const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv';
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('The file could not be read.'));
    r.onload = () => {
      const s = String(r.result ?? '');
      resolve(
        isCsv ? { format: 'CSV', content: s } : { format: 'XLSX', content: s.slice(s.indexOf(',') + 1) },
      );
    };
    if (isCsv) r.readAsText(file);
    else r.readAsDataURL(file);
  });
}

const createdRoute = (kind: ImportKind) =>
  ({
    ProductList: '/ops/warehouse/product-lists/$id',
    GRN: '/ops/warehouse/grns/$id',
    OutboundRequest: '/ops/warehouse/outbound/$id',
    POD: '/ops/warehouse/pods/$id',
  })[kind] as '/ops/warehouse/grns/$id';

export function ImportDialog({
  open,
  onClose,
  kinds,
  fixed,
}: {
  open: boolean;
  onClose: () => void;
  /** Document types offered (filtered by permission). */
  kinds: ImportKind[];
  /** Values set by the page that opened it (a POD import is always for one dispatch). */
  fixed?: {
    customerId: string;
    warehouseId: string;
    sourceDispatchId?: string;
    sourceReleaseOrderId?: string;
  };
}) {
  const can = useCan();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useWhWrite();
  const allowed = kinds.filter((k) => can(KIND[k].perm));
  const [kind, setKind] = useState<ImportKind>(allowed[0] ?? 'ProductList');
  const [h, setH] = useState({
    customerId: fixed?.customerId ?? '',
    warehouseId: fixed?.warehouseId ?? '',
    sourceDocumentRef: '',
    sheetName: '',
    headerRowIndex: '1',
  });
  const [file, setFile] = useState<File>();
  const [problem, setProblem] = useState<string>();
  const [result, setResult] = useState<Batch>();
  const [opts, setOpts] = useState({
    autoCreateMissingSkus: false,
    submitImmediately: true,
    approveImmediately: false,
    vendorGrnReference: '',
    receiptDateUtc: '',
    recipientName: '',
  });
  const [keys] = useState(() => ({ stage: newIdempotencyKey(), confirm: newIdempotencyKey() }));
  const k = KIND[kind];
  const base = `${WH}/${k.group}`;
  const set = (f: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [f]: v }));
  const close = () => {
    write.reset();
    setResult(undefined);
    setFile(undefined);
    setProblem(undefined);
    onClose();
  };

  const stage = async () => {
    setProblem(undefined);
    if (!h.customerId || !h.warehouseId) return setProblem('Choose the customer and the warehouse.');
    if (!file) return setProblem('Choose the spreadsheet (.xlsx or .csv).');
    if (file.size > MAX_BYTES) return setProblem('The file is larger than 5 MB.');
    if (kind === 'POD' && !fixed?.sourceDispatchId) return setProblem('Open the dispatch to import its POD.');
    let read;
    try {
      read = await readFile(file);
    } catch (e) {
      return setProblem((e as Error).message);
    }
    write.mutate(
      {
        method: 'post',
        path: `${base}/stage`,
        body: {
          customerId: h.customerId,
          warehouseId: h.warehouseId,
          documentType: kind,
          sourceFileName: file.name,
          sourceDocumentRef: h.sourceDocumentRef.trim() || null,
          fileFormat: read.format,
          base64FileContent: read.format === 'XLSX' ? read.content : null,
          csvContent: read.format === 'CSV' ? read.content : null,
          sheetName: h.sheetName.trim() || null,
          headerRowIndex: Number(h.headerRowIndex) || 1,
          idempotencyKey: keys.stage,
          ...(k.group === 'outbound-imports'
            ? {
                sourceDispatchId: fixed?.sourceDispatchId ?? null,
                sourceReleaseOrderId: fixed?.sourceReleaseOrderId ?? null,
              }
            : {}),
        },
      },
      { onSuccess: (r) => setResult(r as unknown as Batch) },
    );
  };

  const validate = () =>
    result &&
    write.mutate(
      {
        method: 'post',
        path: `${base}/${encodeURIComponent(result.batch.id)}/validate`,
        body: { concurrencyStamp: result.batch.concurrencyStamp, mappingProfileId: null },
      },
      { onSuccess: (r) => setResult(r as unknown as Batch) },
    );

  const confirm = () =>
    result &&
    write.mutate(
      {
        method: 'post',
        path: `${base}/${encodeURIComponent(result.batch.id)}/confirm`,
        body:
          k.group === 'imports'
            ? {
                concurrencyStamp: result.batch.concurrencyStamp,
                autoCreateMissingSkus: opts.autoCreateMissingSkus,
                vendorGrnReference: kind === 'GRN' ? opts.vendorGrnReference.trim() || null : null,
                receiptDateUtc: kind === 'GRN' ? isoOrNull(opts.receiptDateUtc) : null,
                idempotencyKey: keys.confirm,
              }
            : {
                concurrencyStamp: result.batch.concurrencyStamp,
                submitImmediately:
                  kind === 'OutboundRequest' && (opts.submitImmediately || opts.approveImmediately),
                approveImmediately: kind === 'OutboundRequest' && opts.approveImmediately,
                recipientName: opts.recipientName.trim() || null,
                idempotencyKey: keys.confirm,
              },
      },
      {
        onSuccess: (r) => {
          const id = String(
            (r as Row | undefined)?.createdEntityId ??
              ((r as unknown as Batch | undefined)?.batch?.createdEntityId as string | undefined) ??
              '',
          );
          toast({ title: `${k.label} imported` });
          close();
          if (id) {
            if (kind === 'GRN') rememberDoc('grns', id, undefined);
            if (kind === 'POD') rememberDoc('pods', id, undefined);
            void navigate({ to: createdRoute(kind), params: { id } });
          }
        },
      },
    );

  const b = result?.batch;
  const validated = b?.validationStatus === 'Validated';
  const newSkus = Number(b?.newSkuCount ?? 0);
  return (
    <Dialog
      open={open}
      onClose={close}
      title={result ? `Check the ${k.label.toLowerCase()} import` : 'Import from a spreadsheet'}
      description={
        result
          ? 'Nothing is created until you confirm. Fix the file and import again if rows have errors.'
          : 'Upload the Excel or CSV file you received. Columns such as SKU, Quantity, UOM, Batch and ExpiryDate are recognised automatically.'
      }
      size="xl"
    >
      {!result ? (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void stage();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {allowed.length > 1 ? (
              <PickField
                label="Document"
                required
                options={allowed.map((x) => ({ value: x, label: KIND[x].label }))}
                value={kind}
                onChange={(v) => setKind(v as ImportKind)}
              />
            ) : null}
            {fixed ? null : (
              <>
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
              </>
            )}
            <TextField
              label="Customer document reference"
              value={h.sourceDocumentRef}
              onChange={(e) => set('sourceDocumentRef')(e.target.value)}
              hint="The same reference cannot be imported twice with different content."
            />
            <TextField
              label="Sheet name"
              value={h.sheetName}
              onChange={(e) => set('sheetName')(e.target.value)}
              hint="Blank = first sheet."
            />
            <TextField
              label="Header row"
              inputMode="numeric"
              value={h.headerRowIndex}
              onChange={(e) => set('headerRowIndex')(e.target.value)}
            />
          </div>
          <label className="flex flex-col gap-1 text-body-s">
            <span className="font-medium">
              Spreadsheet <span aria-hidden="true">*</span>
            </span>
            <input
              type="file"
              aria-label="Spreadsheet"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="text-body-s"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
            <span className="text-caption text-fg-muted">.xlsx or .csv, up to 5 MB.</span>
          </label>
          {problem ? (
            <p role="alert" className="text-body-s text-danger">
              {problem}
            </p>
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex gap-2">
            <Button type="submit" icon={<FileUp aria-hidden="true" />} disabled={write.isPending}>
              {write.isPending ? 'Reading…' : 'Read file'}
            </Button>
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="status">
            <Badge tone={validated ? 'success' : b?.validationStatus === 'Invalid' ? 'danger' : 'info'}>
              {words(b?.validationStatus)}
            </Badge>
            <Badge tone="neutral">{qty(b?.totalRows)} rows</Badge>
            <Badge tone="success">{qty(b?.validRows)} valid</Badge>
            {Number(b?.errorRows) > 0 ? <Badge tone="danger">{qty(b?.errorRows)} with errors</Badge> : null}
            {Number(b?.warningRows) > 0 ? <Badge tone="warning">{qty(b?.warningRows)} warnings</Badge> : null}
            {newSkus > 0 ? <Badge tone="warning">{newSkus} new SKUs</Badge> : null}
          </div>
          <RowsTable
            caption="Imported rows"
            rows={result.rows}
            empty="No rows found — check the header row and sheet name."
            columns={[
              col('n', 'Row', (r) => d(r.rowNumber)),
              col('sku', 'SKU', (r) => (
                <div>
                  <span className="font-medium">{d(r.normalizedSku ?? r.rawSku)}</span>
                  {r.isNewSku ? (
                    <Badge tone="warning" className="ml-2">
                      New SKU
                    </Badge>
                  ) : null}
                  <span className="block text-caption text-fg-muted">{d(r.description)}</span>
                </div>
              )),
              col('q', 'Quantity', (r) => `${qty(r.quantity)} ${d(r.sourceUomCode)}`),
              col('b', 'Batch / expiry', (r) => `${d(r.batchLotNumber)} · ${d(r.expiryDate)}`, false),
              col('e', 'Check', (r) => {
                const errs = messages(r.errorsJson);
                const warns = messages(r.warningsJson);
                return errs.length || warns.length ? (
                  <ul className="space-y-0.5 text-caption">
                    {errs.map((m) => (
                      <li key={m} className="text-danger">
                        {m}
                      </li>
                    ))}
                    {warns.map((m) => (
                      <li key={m} className="text-fg-muted">
                        {m}
                      </li>
                    ))}
                  </ul>
                ) : r.isValid === false ? (
                  <span className="text-danger">Invalid</span>
                ) : (
                  <span className="text-success">OK</span>
                );
              }),
            ]}
          />
          {k.group === 'imports' ? (
            <div className="grid gap-4 sm:grid-cols-3">
              {newSkus > 0 && can('sku_autocreate')
                ? CheckRow(
                    'Create the new SKUs',
                    opts.autoCreateMissingSkus,
                    (v) => setOpts((o) => ({ ...o, autoCreateMissingSkus: v })),
                    'Adds them to the customer’s product master.',
                  )
                : null}
              {kind === 'GRN' ? (
                <>
                  <TextField
                    label="Vendor GRN reference"
                    value={opts.vendorGrnReference}
                    onChange={(e) => setOpts((o) => ({ ...o, vendorGrnReference: e.target.value }))}
                  />
                  <TextField
                    label="Received at"
                    type="datetime-local"
                    value={opts.receiptDateUtc}
                    onChange={(e) => setOpts((o) => ({ ...o, receiptDateUtc: e.target.value }))}
                    hint="Blank = now."
                  />
                </>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-wrap gap-6">
              {kind === 'OutboundRequest' ? (
                <>
                  {can('outbound_manage')
                    ? CheckRow('Submit now', opts.submitImmediately, (v) =>
                        setOpts((o) => ({ ...o, submitImmediately: v })),
                      )
                    : null}
                  {can('outbound_approve')
                    ? CheckRow('Approve now', opts.approveImmediately, (v) =>
                        setOpts((o) => ({ ...o, approveImmediately: v })),
                      )
                    : null}
                </>
              ) : (
                <TextField
                  label="Received by"
                  value={opts.recipientName}
                  onChange={(e) => setOpts((o) => ({ ...o, recipientName: e.target.value }))}
                />
              )}
            </div>
          )}
          {newSkus > 0 && !can('sku_autocreate') && k.group === 'imports' ? (
            <p className="text-caption text-fg-muted">
              New SKUs must be added to the product master first (you cannot create them from an import).
            </p>
          ) : null}
          {write.error ? <ErrorNote error={write.error} /> : null}
          <div className="flex flex-wrap gap-2">
            {validated ? (
              <Button onClick={confirm} disabled={write.isPending}>
                Create {k.label.toLowerCase()}
              </Button>
            ) : (
              <Button onClick={validate} disabled={write.isPending}>
                Check rows again
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                write.reset();
                setResult(undefined);
              }}
            >
              Choose another file
            </Button>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
