import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import clsx from 'clsx';
import { Ban, CheckCircle2, Download, FileDown, Link2, RefreshCw, Wrench } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Pagination } from '@/shared/ui/DataTable';
import { Dialog } from '@/shared/ui/Dialog';
import { TextareaField, TextField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { StickyActionBar } from '@/shared/ui/shortcuts';
import { useToast } from '@/shared/ui/Toast';
import { formatDateTime, formatNumber } from '@/shared/utils/format';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { CUSTOMER, UOM, WAREHOUSE } from '@/features/ops-warehouse/wh-api';
import {
  CREATED_ROUTE,
  DOC_PERM,
  DOC_TYPES,
  OUTBOUND_APPROVE,
  PERM,
  canConfirmType,
  docLabel,
  fieldLabel,
  importsApi,
  importsKey,
  newKey,
  rawValues,
  rowIssues,
  safeFileName,
  saveBlob,
  type BatchPreview,
  type ImportRow,
  type Issue,
} from './imports-api';
import { CheckBadge, ImportStatusBadge, Section, Stepper, useCan } from './imports-ui';

const PAGE_SIZE = 50;

interface Col {
  key: string;
  label: string;
  /** Issue `Field` values reported against this cell. */
  fields: string[];
  value: (r: ImportRow) => ReactNode;
}
const n = (v: number | null | undefined) => (v == null ? '' : formatNumber(v));
const BASE: Col[] = [
  { key: 'sku', label: 'SKU', fields: ['SKU'], value: (r) => r.normalizedSku ?? r.rawSku ?? '' },
  { key: 'description', label: 'Description', fields: ['Description'], value: (r) => r.description ?? '' },
  { key: 'quantity', label: 'Quantity', fields: ['Quantity'], value: (r) => n(r.quantity) },
  { key: 'uom', label: 'Unit', fields: ['UOM'], value: (r) => r.sourceUomCode ?? '' },
  { key: 'batch', label: 'Batch / lot', fields: ['BatchLot'], value: (r) => r.batchLotNumber ?? '' },
  { key: 'expiry', label: 'Expiry', fields: ['ExpiryDate'], value: (r) => r.expiryDate ?? '' },
];
const COLS: Record<string, Col[]> = {
  ProductList: BASE,
  OutboundRequest: [
    ...BASE,
    { key: 'serial', label: 'Serial', fields: ['SerialNumber'], value: (r) => r.serialNumber ?? '' },
  ],
  GRN: [
    ...BASE,
    { key: 'serial', label: 'Serial', fields: ['SerialNumber'], value: (r) => r.serialNumber ?? '' },
    {
      key: 'condition',
      label: 'Good / damaged / other',
      fields: ['GoodQuantity', 'DamagedQuantity', 'OtherConditionQuantity'],
      value: (r) =>
        r.goodQuantity == null && r.damagedQuantity == null && r.otherConditionQuantity == null
          ? ''
          : `${n(r.goodQuantity) || 0} / ${n(r.damagedQuantity) || 0} / ${n(r.otherConditionQuantity) || 0}`,
    },
  ],
  POD: [
    ...BASE.filter((c) => c.key !== 'expiry'),
    { key: 'rejected', label: 'Rejected', fields: ['RejectedQuantity'], value: (r) => n(r.rejectedQuantity) },
    { key: 'damaged', label: 'Damaged', fields: ['DamagedQuantity'], value: (r) => n(r.damagedQuantity) },
  ],
};
const MATCH_LABEL: Record<string, string> = {
  Matched: 'Matched',
  Ambiguous: 'Several possible lines',
  Unmatched: 'No matching line',
};

/** /imports/batches/$batchId — row-level check, fixes, matching, export, confirm, cancel, evidence. */
export function BatchPage() {
  const { batchId } = useParams({ strict: false }) as { batchId: string };
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [fixing, setFixing] = useState<ImportRow>();
  const [resolving, setResolving] = useState<ImportRow>();
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [done, setDone] = useState<{ id: string | null; number: string | null; accepted: number }>();
  const customers = useNames(CUSTOMER);
  const warehouses = useNames(WAREHOUSE);

  const q = useQuery({
    queryKey: [...importsKey, 'batch', batchId, page, errorsOnly],
    retry: false,
    queryFn: ({ signal }) => importsApi.batch(batchId, { page, pageSize: PAGE_SIZE, errorsOnly }, signal),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: [...importsKey] });

  const revalidate = useMutation({
    mutationFn: () => importsApi.validate(batchId, {}),
    onSuccess: () => {
      toast({ title: 'Rows checked again' });
      void refresh();
    },
  });
  const download = useMutation({
    mutationFn: async (what: 'CSV' | 'XLSX' | 'evidence') => {
      const b = q.data!.batch;
      const res =
        what === 'evidence'
          ? await importsApi.evidence(batchId)
          : await importsApi.exportErrors(batchId, what);
      const stem = b.sourceFileName.replace(/\.[^.]+$/, '');
      const fallback =
        what === 'evidence' ? b.sourceFileName : `${stem}-errors.${what === 'XLSX' ? 'xlsx' : 'csv'}`;
      saveBlob(
        res.blob.type ? res.blob : new Blob([res.blob], { type: res.contentType }),
        safeFileName(res.fileName, safeFileName(fallback, 'import-file')),
      );
    },
  });

  if (q.isPending) return <StatusMessage kind="loading" title="Loading the import…" />;
  if (q.isError)
    return (
      <div>
        <PageHeader
          title="Import"
          crumbs={[{ label: 'Data imports', to: '/imports' }, { label: 'Import' }]}
        />
        <ErrorNote error={q.error} />
      </div>
    );
  const { batch: b, summary: s, rows, totalRowCount } = q.data;
  const pending = b.confirmationStatus === 'Pending';
  const cols = COLS[b.documentType] ?? BASE;
  const isPod = b.documentType === 'POD';
  const typeOk = canConfirmType(b.documentType);
  const docPerm = DOC_PERM[b.documentType];
  const mayConfirm = can(PERM.confirm) && (!docPerm || can(docPerm));
  const mayPartial = s.canConfirmPartial && can(PERM.partialConfirm) && s.errorRows > 0;
  const confirmable = pending && typeOk && mayConfirm && (s.canConfirmAtomic || mayPartial);

  return (
    <div className="space-y-6">
      <PageHeader
        title={b.sourceFileName}
        description={`${docLabel(b.documentType)} for ${customers[b.customerId] ?? 'the customer'} at ${warehouses[b.warehouseId] ?? 'the warehouse'}`}
        crumbs={[{ label: 'Data imports', to: '/imports' }, { label: b.sourceFileName }]}
        meta={
          <div className="flex flex-wrap gap-2">
            <CheckBadge s={b.validationStatus} />
            <ImportStatusBadge s={b.confirmationStatus} />
          </div>
        }
      />
      {pending ? <Stepper step={3} /> : null}

      {done ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-success/30 bg-success-subtle p-4"
        >
          <CheckCircle2 aria-hidden="true" className="size-5 text-success" />
          <span className="text-body-s">
            {formatNumber(done.accepted)} rows imported{done.number ? ` as ${done.number}` : ''}.
          </span>
          {done.id && CREATED_ROUTE[b.documentType] ? (
            <Link
              to={CREATED_ROUTE[b.documentType] as '/ops/warehouse/grns/$id'}
              params={{ id: done.id }}
              className="text-body-s font-medium underline"
            >
              Open the {DOC_TYPES[b.documentType]?.label ?? 'document'}
            </Link>
          ) : null}
        </div>
      ) : null}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Rows', s.totalRows],
          ['Ready', s.validRows],
          ['With errors', s.errorRows],
          ['With warnings', s.warningRows],
          ['Need matching', s.ambiguousRows],
          ['New SKUs', s.newSkuCount],
        ].map(([label, v]) => (
          <div key={label} className="rounded-xl border border-border-subtle bg-surface p-4">
            <p className="text-caption text-fg-muted">{label}</p>
            <p className="text-[20px] font-semibold tabular-nums">{formatNumber(Number(v))}</p>
          </div>
        ))}
      </section>

      {pending && b.validationStatus === 'RevalidationRequired' ? (
        <StatusMessage
          kind="empty"
          title="Rows were changed — check again before confirming"
          action={
            can(PERM.validate) ? (
              <Button
                icon={<RefreshCw aria-hidden="true" />}
                busy={revalidate.isPending}
                onClick={() => revalidate.mutate()}
              >
                Check again
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {pending && b.validationStatus === 'Staged' ? (
        <StatusMessage
          kind="empty"
          title="These rows have not been checked yet"
          action={
            can(PERM.validate) ? (
              <Button
                icon={<RefreshCw aria-hidden="true" />}
                busy={revalidate.isPending}
                onClick={() => revalidate.mutate()}
              >
                Check rows
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {pending && !typeOk ? (
        <StatusMessage
          kind="denied"
          title="This kind of import cannot be confirmed here"
          description="It has not been reviewed for accounting effects yet. You can check and fix rows, export errors or cancel."
        />
      ) : null}
      {b.confirmationStatus === 'Cancelled' ? (
        <StatusMessage
          kind="empty"
          title="This import was cancelled"
          description={b.cancelReason ? `Reason: ${b.cancelReason}` : undefined}
        />
      ) : null}
      {revalidate.isError ? <ErrorNote error={revalidate.error} /> : null}
      {download.isError ? <ErrorNote error={download.error} /> : null}

      <Section
        title="Rows"
        actions={
          <>
            <label className="flex items-center gap-2 text-body-s">
              <input
                type="checkbox"
                checked={errorsOnly}
                onChange={(e) => {
                  setErrorsOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Only rows with problems
            </label>
            {can(PERM.errorExport) && s.errorRows > 0 ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FileDown aria-hidden="true" />}
                  onClick={() => download.mutate('CSV')}
                >
                  Errors as CSV
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<FileDown aria-hidden="true" />}
                  onClick={() => download.mutate('XLSX')}
                >
                  Errors as Excel
                </Button>
              </>
            ) : null}
          </>
        }
      >
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="w-full text-body-s">
            <caption className="sr-only">Imported rows with the problems found in each cell</caption>
            <thead className="bg-surface-muted text-left text-caption text-fg-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Row
                </th>
                {cols.map((c) => (
                  <th key={c.key} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                    {c.label}
                  </th>
                ))}
                {isPod ? (
                  <th scope="col" className="px-3 py-2 font-medium">
                    Dispatch line
                  </th>
                ) : null}
                <th scope="col" className="px-3 py-2 font-medium">
                  Result
                </th>
                {pending ? (
                  <th scope="col" className="px-3 py-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const errs = rowIssues(r.structuredErrorsJson, r.errorsJson);
                const warns = rowIssues(r.structuredWarningsJson, r.warningsJson).map((w) => ({
                  ...w,
                  severity: 'Warning',
                }));
                const all = [...errs, ...warns];
                const cellIssues = (c: Col) => all.filter((i) => i.field && c.fields.includes(i.field));
                const placed = new Set(cols.flatMap((c) => cellIssues(c)));
                const rowLevel = all.filter((i) => !placed.has(i));
                const needsMatch =
                  isPod && (r.sourceMatchStatus === 'Ambiguous' || r.sourceMatchStatus === 'Unmatched');
                return (
                  <tr key={r.id} className="border-t border-border-subtle align-top" data-row={r.rowNumber}>
                    <th scope="row" className="px-3 py-2 text-left font-medium tabular-nums">
                      {r.rowNumber}
                    </th>
                    {cols.map((c) => (
                      <Cell
                        key={c.key}
                        issues={cellIssues(c)}
                        raw={c.key === 'sku' && r.isNewSku ? 'New SKU' : undefined}
                      >
                        {c.value(r)}
                      </Cell>
                    ))}
                    {isPod ? (
                      <td className="px-3 py-2">
                        {r.sourceMatchStatus && r.sourceMatchStatus !== 'NotApplicable' ? (
                          <Badge tone={r.sourceMatchStatus === 'Matched' ? 'success' : 'warning'}>
                            {MATCH_LABEL[r.sourceMatchStatus] ?? r.sourceMatchStatus}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    ) : null}
                    <td className="px-3 py-2">
                      {r.isValid ? <Badge tone="success">OK</Badge> : <Badge tone="danger">Error</Badge>}
                      {rowLevel.length ? (
                        <ul className="mt-1 space-y-0.5 text-caption">
                          {rowLevel.map((i, k) => (
                            <li
                              key={k}
                              className={i.severity === 'Warning' ? 'text-fg-muted' : 'text-danger'}
                            >
                              {i.message}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                    {pending ? (
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {needsMatch && can(PERM.resolve) ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Link2 aria-hidden="true" />}
                            onClick={() => setResolving(r)}
                          >
                            Match line<span className="sr-only"> for row {r.rowNumber}</span>
                          </Button>
                        ) : null}
                        {can(PERM.validate) && (!r.isValid || warns.length) ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Wrench aria-hidden="true" />}
                            onClick={() => setFixing(r)}
                          >
                            Fix<span className="sr-only"> row {r.rowNumber}</span>
                          </Button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={cols.length + 4} className="px-3 py-8 text-center text-fg-muted">
                    {errorsOnly ? 'No rows with problems. Untick the filter to see every row.' : 'No rows.'}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {totalRowCount > PAGE_SIZE ? (
          <Pagination page={page} pageSize={PAGE_SIZE} total={totalRowCount} onPageChange={setPage} />
        ) : null}
      </Section>

      <Section title="Details">
        <dl className="grid gap-x-6 gap-y-3 text-body-s sm:grid-cols-3">
          <Item label="Started">{formatDateTime(b.createdAtUtc)}</Item>
          <Item label="Customer document reference">{b.sourceDocumentRef ?? '—'}</Item>
          <Item label="Mapping">
            {b.mappingProfileVersion
              ? `Saved profile, version ${b.mappingProfileVersion}`
              : 'Matched on upload'}
          </Item>
          <Item label="Checked">{b.validationRevision ? `${b.validationRevision} time(s)` : 'Not yet'}</Item>
          {b.confirmedAtUtc ? <Item label="Imported">{formatDateTime(b.confirmedAtUtc)}</Item> : null}
          {b.cancelledAtUtc ? <Item label="Cancelled">{formatDateTime(b.cancelledAtUtc)}</Item> : null}
          {b.confirmationStatus !== 'Pending' && b.confirmationStatus !== 'Cancelled' ? (
            <Item label="Rows accepted / rejected">{`${b.acceptedRows} / ${b.rejectedRows}`}</Item>
          ) : null}
        </dl>
        {can(PERM.evidence) ? (
          <div className="mt-4">
            <Button
              variant="secondary"
              icon={<Download aria-hidden="true" />}
              busy={download.isPending && download.variables === 'evidence'}
              onClick={() => download.mutate('evidence')}
            >
              Download the original file
            </Button>
          </div>
        ) : null}
      </Section>

      {pending ? (
        <StickyActionBar
          summary={
            <span className="text-body-s text-fg-muted">
              {s.canConfirmAtomic
                ? `All ${formatNumber(s.validRows)} rows are ready.`
                : `${formatNumber(s.validRows)} of ${formatNumber(s.totalRows)} rows are ready.`}
            </span>
          }
        >
          {can(PERM.cancel) ? (
            <Button variant="secondary" icon={<Ban aria-hidden="true" />} onClick={() => setCancelling(true)}>
              Cancel import
            </Button>
          ) : null}
          {can(PERM.validate) &&
          b.validationStatus !== 'Staged' &&
          b.validationStatus !== 'RevalidationRequired' ? (
            <Button
              variant="secondary"
              icon={<RefreshCw aria-hidden="true" />}
              busy={revalidate.isPending}
              onClick={() => revalidate.mutate()}
            >
              Check again
            </Button>
          ) : null}
          {typeOk && mayConfirm ? (
            <Button
              icon={<CheckCircle2 aria-hidden="true" />}
              disabled={!confirmable}
              onClick={() => setConfirming(true)}
            >
              Confirm import
            </Button>
          ) : null}
        </StickyActionBar>
      ) : null}

      {fixing ? (
        <FixRowDialog
          data={q.data}
          row={fixing}
          onClose={() => setFixing(undefined)}
          onDone={() => {
            setFixing(undefined);
            toast({
              title: `Row ${fixing.rowNumber} corrected`,
              body: 'Check the rows again before confirming.',
            });
            void refresh();
          }}
        />
      ) : null}
      {resolving ? (
        <ResolveDialog
          data={q.data}
          row={resolving}
          onClose={() => setResolving(undefined)}
          onDone={() => {
            setResolving(undefined);
            toast({ title: `Row ${resolving.rowNumber} matched to the dispatch` });
            void refresh();
          }}
        />
      ) : null}
      {confirming ? (
        <ConfirmDialog
          data={q.data}
          partialOnly={!s.canConfirmAtomic && mayPartial}
          canApprove={can(OUTBOUND_APPROVE)}
          onClose={() => setConfirming(false)}
          onDone={(r) => {
            setConfirming(false);
            setDone({
              id: r.createdDocumentId,
              number: r.createdDocumentNumber,
              accepted: r.acceptedRowCount,
            });
            toast({ title: `${docLabel(b.documentType)} imported` });
            void refresh();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          data={q.data}
          onClose={() => setCancelling(false)}
          onDone={() => {
            setCancelling(false);
            toast({ title: 'Import cancelled' });
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function Cell({ issues, children, raw }: { issues: Issue[]; children: ReactNode; raw?: string }) {
  const err = issues.some((i) => i.severity !== 'Warning');
  return (
    <td
      className={clsx(
        'px-3 py-2',
        err && 'bg-danger-subtle ring-1 ring-inset ring-danger/40',
        !err && issues.length > 0 && 'bg-warning-subtle',
      )}
    >
      <span>{children === '' || children == null ? <span className="text-fg-muted">—</span> : children}</span>
      {raw ? (
        <Badge tone="warning" className="ml-2">
          {raw}
        </Badge>
      ) : null}
      {issues.map((i, k) => (
        <span
          key={k}
          className={clsx('mt-0.5 block text-caption', err ? 'text-danger' : 'text-fg-secondary')}
        >
          {i.message}
          {i.suggestion ? ` ${i.suggestion}` : ''}
        </span>
      ))}
    </td>
  );
}

// ------------------------------------------------------------------ dialogs

function FixRowDialog({
  data,
  row,
  onClose,
  onDone,
}: {
  data: BatchPreview;
  row: ImportRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = data.batch.documentType;
  const init = {
    normalizedSku: row.normalizedSku ?? row.rawSku ?? '',
    description: row.description ?? '',
    quantity: row.quantity == null ? '' : String(row.quantity),
    sourceUomCode: row.sourceUomCode ?? '',
    batchLotNumber: row.batchLotNumber ?? '',
    expiryDate: row.expiryDate ?? '',
    serialNumber: row.serialNumber ?? '',
    goodQuantity: row.goodQuantity == null ? '' : String(row.goodQuantity),
    damagedQuantity: row.damagedQuantity == null ? '' : String(row.damagedQuantity),
    otherConditionQuantity: row.otherConditionQuantity == null ? '' : String(row.otherConditionQuantity),
  };
  const [v, setV] = useState(init);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof init) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const issues = rowIssues(row.structuredErrorsJson, row.errorsJson);
  const raw = rawValues(row.rawValuesJson);
  const changed = (k: keyof typeof init) => v[k].trim() !== init[k].trim() && v[k].trim() !== '';
  const num = (k: keyof typeof init) => (changed(k) ? Number(v[k]) : null);
  const str = (k: keyof typeof init) => (changed(k) ? v[k].trim() : null);
  const m = useMutation({
    mutationFn: () =>
      importsApi.correct(data.batch.id, row.id, {
        concurrencyStamp: data.batch.concurrencyStamp,
        normalizedSku: str('normalizedSku'),
        quantity: num('quantity'),
        sourceUomCode: str('sourceUomCode'),
        batchLotNumber: str('batchLotNumber'),
        expiryDate: str('expiryDate'),
        serialNumber: str('serialNumber'),
        description: str('description'),
        goodQuantity: t === 'GRN' ? num('goodQuantity') : null,
        damagedQuantity: t === 'GRN' ? num('damagedQuantity') : null,
        otherConditionQuantity: t === 'GRN' ? num('otherConditionQuantity') : null,
        reason: reason.trim(),
      }),
    onSuccess: onDone,
  });
  const submit = () => {
    setProblem(undefined);
    const keys = Object.keys(init) as (keyof typeof init)[];
    if (!keys.some(changed)) return setProblem('Change at least one value.');
    for (const k of ['quantity', 'goodQuantity', 'damagedQuantity', 'otherConditionQuantity'] as const)
      if (changed(k) && (!Number.isFinite(Number(v[k])) || Number(v[k]) < 0))
        return setProblem('Quantities must be numbers of 0 or more.');
    if (!reason.trim()) return setProblem('Say why the row is being corrected.');
    m.mutate();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Fix row ${row.rowNumber}`}
      description="Your change is recorded with the reason. The original file is kept as it was."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep as is
          </Button>
          <Button busy={m.isPending} onClick={submit}>
            Save correction
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {issues.length ? (
          <ul className="space-y-1 rounded-lg bg-danger-subtle p-3 text-body-s">
            {issues.map((i, k) => (
              <li key={k}>
                {i.field ? <strong>{fieldLabel(i.field)}: </strong> : null}
                {i.message}
              </li>
            ))}
          </ul>
        ) : null}
        {Object.keys(raw).length ? (
          <p className="text-caption text-fg-muted">
            In the file:{' '}
            {Object.entries(raw)
              .map(([k, x]) => `${k} “${x}”`)
              .join(' · ')}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="SKU"
            value={v.normalizedSku}
            onChange={(e) => set('normalizedSku')(e.target.value)}
          />
          <TextField
            label="Description"
            value={v.description}
            onChange={(e) => set('description')(e.target.value)}
          />
          <TextField
            label="Quantity"
            inputMode="decimal"
            value={v.quantity}
            onChange={(e) => set('quantity')(e.target.value)}
          />
          <LookupPick label="Unit" spec={UOM} value={v.sourceUomCode} onChange={set('sourceUomCode')} />
          <TextField
            label="Batch / lot"
            value={v.batchLotNumber}
            onChange={(e) => set('batchLotNumber')(e.target.value)}
          />
          {t !== 'POD' ? (
            <TextField
              label="Expiry date"
              type="date"
              value={v.expiryDate}
              onChange={(e) => set('expiryDate')(e.target.value)}
            />
          ) : null}
          {t !== 'ProductList' ? (
            <TextField
              label="Serial number"
              value={v.serialNumber}
              onChange={(e) => set('serialNumber')(e.target.value)}
            />
          ) : null}
          {t === 'GRN' ? (
            <>
              <TextField
                label="Good quantity"
                inputMode="decimal"
                value={v.goodQuantity}
                onChange={(e) => set('goodQuantity')(e.target.value)}
              />
              <TextField
                label="Damaged quantity"
                inputMode="decimal"
                value={v.damagedQuantity}
                onChange={(e) => set('damagedQuantity')(e.target.value)}
              />
              <TextField
                label="Other condition quantity"
                inputMode="decimal"
                value={v.otherConditionQuantity}
                onChange={(e) => set('otherConditionQuantity')(e.target.value)}
              />
            </>
          ) : null}
        </div>
        <TextareaField
          label="Reason for the correction"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {m.isError ? <ErrorNote error={m.error} /> : null}
      </div>
    </Dialog>
  );
}

function ResolveDialog({
  data,
  row,
  onClose,
  onDone,
}: {
  data: BatchPreview;
  row: ImportRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const c = useQuery({
    queryKey: [...importsKey, 'candidates', data.batch.id, row.id],
    retry: false,
    queryFn: ({ signal }) => importsApi.candidates(data.batch.id, row.id, signal),
  });
  const [mode, setMode] = useState<'one' | 'split'>('one');
  const [selected, setSelected] = useState('');
  const [split, setSplit] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [problem, setProblem] = useState<string>();
  const need = row.quantity ?? 0;
  const total = Object.values(split).reduce((a, x) => a + (Number(x) || 0), 0);
  const m = useMutation({
    mutationFn: () =>
      importsApi.resolveSource(data.batch.id, row.id, {
        concurrencyStamp: data.batch.concurrencyStamp,
        selectedSourceLineId: mode === 'one' ? selected : null,
        allocations:
          mode === 'split'
            ? Object.entries(split)
                .filter(([, x]) => Number(x) > 0)
                .map(([sourceLineId, x]) => ({ sourceLineId, allocatedQuantity: Number(x) }))
            : null,
        resolutionNotes: notes.trim() || null,
      }),
    onSuccess: onDone,
  });
  const submit = () => {
    setProblem(undefined);
    if (mode === 'one' && !selected) return setProblem('Choose the dispatch line.');
    if (mode === 'split' && Math.abs(total - need) > 0.0001)
      return setProblem(`The split must add up to ${formatNumber(need)} (now ${formatNumber(total)}).`);
    m.mutate();
  };
  const lines = c.data ?? [];
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Match row ${row.rowNumber} to the dispatch`}
      description={`${row.normalizedSku ?? row.rawSku ?? 'Item'} · ${formatNumber(need)} ${row.sourceUomCode ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button busy={m.isPending} disabled={!lines.length} onClick={submit}>
            Save match
          </Button>
        </>
      }
    >
      {c.isPending ? <p className="text-body-s text-fg-muted">Looking for matching lines…</p> : null}
      {c.isError ? <ErrorNote error={c.error} /> : null}
      {c.isSuccess && !lines.length ? (
        <StatusMessage
          kind="empty"
          title="No dispatch line matches this item"
          description="Fix the SKU on the row, or cancel this import if the item was not dispatched."
        />
      ) : null}
      {lines.length ? (
        <div className="space-y-4">
          <fieldset className="flex flex-wrap gap-4 text-body-s">
            <legend className="sr-only">How to match</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="how" checked={mode === 'one'} onChange={() => setMode('one')} />
              One line
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="how" checked={mode === 'split'} onChange={() => setMode('split')} />
              Split across lines
            </label>
          </fieldset>
          <table className="w-full text-body-s">
            <caption className="sr-only">Dispatch lines for this item</caption>
            <thead className="text-left text-caption text-fg-muted">
              <tr>
                <th scope="col" className="py-1">
                  Line
                </th>
                <th scope="col" className="py-1">
                  Batch / serial
                </th>
                <th scope="col" className="py-1 text-right">
                  Still to deliver
                </th>
                <th scope="col" className="py-1 text-right">
                  {mode === 'one' ? 'Use' : 'Quantity'}
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-t border-border-subtle">
                  <td className="py-2">Line {l.lineNumber}</td>
                  <td className="py-2">{[l.batchLot, l.serialNumber].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="py-2 text-right tabular-nums">
                    {formatNumber(l.remainingDeliverableBaseQuantity)}
                  </td>
                  <td className="py-2 text-right">
                    {mode === 'one' ? (
                      <input
                        type="radio"
                        name="line"
                        aria-label={`Use line ${l.lineNumber}`}
                        checked={selected === l.id}
                        onChange={() => setSelected(l.id)}
                      />
                    ) : (
                      <input
                        aria-label={`Quantity from line ${l.lineNumber}`}
                        inputMode="decimal"
                        className="h-8 w-24 rounded-md border border-border bg-surface px-2 text-right"
                        value={split[l.id] ?? ''}
                        onChange={(e) => setSplit((s) => ({ ...s, [l.id]: e.target.value }))}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {mode === 'split' ? (
            <p className="text-caption text-fg-muted" role="status">
              Split {formatNumber(total)} of {formatNumber(need)}.
            </p>
          ) : null}
          <TextField label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 text-body-s text-danger">
          {problem}
        </p>
      ) : null}
      {m.isError ? (
        <div className="mt-3">
          <ErrorNote error={m.error} />
        </div>
      ) : null}
    </Dialog>
  );
}

function ConfirmDialog({
  data,
  partialOnly,
  canApprove,
  onClose,
  onDone,
}: {
  data: BatchPreview;
  partialOnly: boolean;
  canApprove: boolean;
  onClose: () => void;
  onDone: (r: Awaited<ReturnType<typeof importsApi.confirm>>) => void;
}) {
  const { batch: b, summary: s } = data;
  const t = b.documentType;
  const [key] = useState(newKey);
  const [o, setO] = useState({
    vendorGrnReference: '',
    receiptDate: '',
    deliveryDate: '',
    recipientName: '',
    statementAsOf: '',
    submitImmediately: false,
    approveImmediately: false,
  });
  const iso = (d: string) => (d ? new Date(d).toISOString() : null);
  const isStatement = t === 'VendorStockStatement' || t === 'CustomerStockStatement';
  const m = useMutation({
    mutationFn: () =>
      importsApi.confirm(b.id, {
        concurrencyStamp: b.concurrencyStamp,
        expectedValidationFingerprint: s.validationFingerprint,
        partialAcceptance: partialOnly,
        acceptedRowIds: null,
        submitImmediately: t === 'OutboundRequest' && (o.submitImmediately || o.approveImmediately),
        approveImmediately: t === 'OutboundRequest' && o.approveImmediately,
        jobId: null,
        jobServiceLineId: null,
        vendorGrnReference: t === 'GRN' ? o.vendorGrnReference.trim() || null : null,
        receiptDateUtc: t === 'GRN' ? iso(o.receiptDate) : null,
        deliveryDateUtc: t === 'POD' ? iso(o.deliveryDate) : null,
        recipientName: t === 'POD' ? o.recipientName.trim() || null : null,
        idempotencyKey: key,
        statementAsOfUtc: isStatement ? iso(o.statementAsOf) : null,
      }),
    onSuccess: onDone,
  });
  const count = s.validRows;
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`Confirm import: ${docLabel(t)}`}
      description="This creates the document from the checked rows. It cannot be undone from here — correct the document itself afterwards."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Not yet
          </Button>
          <Button busy={m.isPending} onClick={() => m.mutate()}>
            Import {formatNumber(count)} rows
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="space-y-1 rounded-lg bg-surface-muted p-4 text-body-s">
          <li>
            Creates <strong>{DOC_TYPES[t]?.creates ?? 'the document'}</strong> with {formatNumber(count)}{' '}
            rows.
          </li>
          {partialOnly ? (
            <li className="text-danger">
              {formatNumber(s.errorRows)} rows with errors will be left out and marked as rejected.
            </li>
          ) : null}
          {s.newSkuCount > 0 ? (
            <li>{formatNumber(s.newSkuCount)} new SKUs will be added if you are allowed to create them.</li>
          ) : null}
          {s.warningRows > 0 ? (
            <li>{formatNumber(s.warningRows)} rows have warnings you have seen.</li>
          ) : null}
          <li>No accounting entries are made by this import.</li>
        </ul>
        {isStatement ? (
          <TextField
            label="Statement taken on (optional)"
            type="datetime-local"
            value={o.statementAsOf}
            onChange={(e) => setO((x) => ({ ...x, statementAsOf: e.target.value }))}
            hint="Our stock is compared as at this time. Nothing in stock is changed by the comparison."
          />
        ) : null}
        {t === 'GRN' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Vendor GRN reference (optional)"
              value={o.vendorGrnReference}
              onChange={(e) => setO((x) => ({ ...x, vendorGrnReference: e.target.value }))}
            />
            <TextField
              label="Received on (optional)"
              type="datetime-local"
              value={o.receiptDate}
              onChange={(e) => setO((x) => ({ ...x, receiptDate: e.target.value }))}
            />
          </div>
        ) : null}
        {t === 'POD' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Delivered on (optional)"
              type="datetime-local"
              value={o.deliveryDate}
              onChange={(e) => setO((x) => ({ ...x, deliveryDate: e.target.value }))}
            />
            <TextField
              label="Received by (optional)"
              value={o.recipientName}
              onChange={(e) => setO((x) => ({ ...x, recipientName: e.target.value }))}
            />
          </div>
        ) : null}
        {t === 'OutboundRequest' ? (
          <div className="space-y-2 text-body-s">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={o.submitImmediately || o.approveImmediately}
                disabled={o.approveImmediately}
                onChange={(e) => setO((x) => ({ ...x, submitImmediately: e.target.checked }))}
              />
              Submit the request straight away
            </label>
            {canApprove ? (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={o.approveImmediately}
                  onChange={(e) => setO((x) => ({ ...x, approveImmediately: e.target.checked }))}
                />
                Also approve it
              </label>
            ) : null}
          </div>
        ) : null}
        {m.isError ? <ErrorNote error={m.error} /> : null}
      </div>
    </Dialog>
  );
}

function CancelDialog({
  data,
  onClose,
  onDone,
}: {
  data: BatchPreview;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string>();
  const m = useMutation({
    mutationFn: () => importsApi.cancel(data.batch.id, data.batch.concurrencyStamp, reason.trim()),
    onSuccess: onDone,
  });
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title="Cancel this import?"
      description="Nothing has been created from it. The original file stays on record."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep import
          </Button>
          <Button
            variant="danger"
            busy={m.isPending}
            onClick={() => (reason.trim() ? m.mutate() : setProblem('Give a reason for cancelling.'))}
          >
            Cancel import
          </Button>
        </>
      }
    >
      <TextareaField
        label="Reason"
        required
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={problem}
      />
      {m.isError ? (
        <div className="mt-3">
          <ErrorNote error={m.error} />
        </div>
      ) : null}
    </Dialog>
  );
}
