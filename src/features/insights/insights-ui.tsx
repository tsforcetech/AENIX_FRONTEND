import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import { DataTable, type Column } from '@/shared/ui/DataTable';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/shared/utils/format';
import type { Dec, ReportColumn, ReportRow } from './reporting-api';
import { cellValue, humanize, rowRecordLink, toNumber } from './report-logic';

/** Plain message for a reporting error; server explanations (restricted, limits) are shown without codes. */
export function reportErrorText(error: unknown): string {
  if (isProblemDetailsError(error)) {
    const detail = error.problem.detail?.replace(/^[A-Za-z]+:\s*/, '');
    if (error.status === 403 && /restricted/i.test(error.problem.title ?? '') && detail) return detail;
    if (error.status === 403) return 'You do not have access to this report or to the records it covers.';
    if (error.status === 400 && detail) return detail;
  }
  return userMessageFor(error);
}

export function ReportError({ error, title }: { error: unknown; title?: string }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  const denied = isProblemDetailsError(error) && error.status === 403;
  return (
    <StatusMessage
      kind={denied ? 'denied' : 'error'}
      title={title ?? reportErrorText(error)}
      description={
        <>
          {title ? <p>{reportErrorText(error)}</p> : null}
          {denied ? <p>Ask your administrator for access.</p> : null}
          {id ? <p>Reference for support: {id}</p> : null}
        </>
      }
    />
  );
}

export function formatCell(col: ReportColumn, v: unknown): ReactNode {
  if (v == null || v === '') return '—';
  if (col.dataType === 'Number') {
    const n = toNumber(v);
    return n == null ? String(v) : formatNumber(n, Number.isInteger(n) ? 0 : 2);
  }
  if (col.dataType === 'Date' && typeof v === 'string') {
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDate(v) : formatDateTime(v);
  }
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return '…';
  return String(v);
}

/** Report rows exactly as the server returned them, typed by the declared columns. */
export function ResultTable({
  caption,
  columns,
  rows,
  loading,
  action,
  empty,
}: {
  caption: string;
  columns: ReportColumn[];
  rows: ReportRow[] | undefined;
  loading?: boolean;
  action?: { label: (row: ReportRow) => string | undefined; onClick: (row: ReportRow) => void };
  empty?: { title: string; description: string };
}) {
  const cols: Column<ReportRow & { __i: number }>[] = columns.map((c) => ({
    key: c.key,
    header: c.header,
    align: c.alignment === 'Right' || c.dataType === 'Number' ? 'right' : 'left',
    cell: (r) => formatCell(c, cellValue(r, c.key)),
  }));
  // BE-075: rows that name their source record open it (resource id, never a typed search).
  if (rows?.some((r) => rowRecordLink(r)))
    cols.push({
      key: '__record',
      header: <span className="sr-only">Record</span>,
      align: 'right',
      cell: (r) => {
        const link = rowRecordLink(r);
        return link ? (
          <Link
            to={link.to}
            params={link.params}
            className="whitespace-nowrap text-body-s font-medium text-brand hover:underline"
          >
            Open record
          </Link>
        ) : null;
      },
    });
  if (action)
    cols.push({
      key: '__action',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (r) => {
        const label = action.label(r);
        return label ? (
          <button
            type="button"
            className="whitespace-nowrap text-body-s font-medium text-brand hover:underline"
            onClick={() => action.onClick(r)}
            aria-label={label}
          >
            Drill down
          </button>
        ) : null;
      },
    });
  return (
    <DataTable
      caption={caption}
      columns={cols}
      rows={rows?.map((r, i) => ({ ...r, __i: i }))}
      rowKey={(r) => String(r.__i)}
      loading={loading}
      emptyTitle={empty?.title ?? 'No records match these filters'}
      emptyDescription={empty?.description ?? 'Widen the dates or clear a filter, then run the report again.'}
    />
  );
}

const fmtTotal = (key: string, v: unknown) => {
  const n = toNumber(v);
  if (n == null) return v == null ? '—' : String(v);
  return /aed$/i.test(key) ? formatMoney(n, 'AED') : formatNumber(n, Number.isInteger(n) ? 0 : 2);
};

/** Totals block — server values only; the browser never adds up report rows. */
export function ServerTotals({
  currencyTotals,
  grandTotals,
  comparisonTotals,
  reconciliationDifference,
}: {
  currencyTotals: Record<string, Dec> | null;
  grandTotals: Record<string, unknown> | null;
  comparisonTotals: Record<string, unknown> | null;
  reconciliationDifference: Dec;
}) {
  const ct = Object.entries(currencyTotals ?? {});
  const gt = Object.entries(grandTotals ?? {});
  const cp = Object.entries(comparisonTotals ?? {});
  const diff = toNumber(reconciliationDifference);
  if (!ct.length && !gt.length && !cp.length && diff == null)
    return (
      <p className="px-5 py-3 text-caption text-fg-muted">
        This report has no totals from the server. Totals are never added up on screen.
      </p>
    );
  return (
    <section aria-label="Totals" className="border-t border-border-subtle px-5 py-4">
      <h3 className="mb-2 text-body-s font-semibold">Totals (from the server)</h3>
      <dl className="grid gap-x-6 gap-y-1 text-body-s sm:grid-cols-2 lg:grid-cols-3">
        {ct.map(([cur, v]) => (
          <div key={`c-${cur}`} className="flex justify-between gap-3">
            <dt className="text-fg-muted">Total in {cur}</dt>
            <dd className="tabular-nums font-medium">{formatMoney(toNumber(v), cur)}</dd>
          </div>
        ))}
        {gt.map(([k, v]) => (
          <div key={`g-${k}`} className="flex justify-between gap-3">
            <dt className="text-fg-muted">{humanize(k)}</dt>
            <dd className="tabular-nums font-medium">{fmtTotal(k, v)}</dd>
          </div>
        ))}
        {cp.map(([k, v]) => (
          <div key={`p-${k}`} className="flex justify-between gap-3">
            <dt className="text-fg-muted">{humanize(k)} (comparison)</dt>
            <dd className="tabular-nums">{fmtTotal(k, v)}</dd>
          </div>
        ))}
        {diff != null ? (
          <div className="flex justify-between gap-3">
            <dt className="text-fg-muted">Reconciliation difference</dt>
            <dd className={diff === 0 ? 'tabular-nums' : 'tabular-nums font-semibold text-danger'}>
              {formatNumber(diff, 2)}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

/** Hand a downloaded file to the browser, then release the object URL. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Readable labels for catalogue metadata values. */
export const basisLabel = (b: string) =>
  ({
    Operational: 'Operational data',
    Financial: 'Posted accounts',
    Hybrid: 'Operational and posted accounts',
  })[b] ?? humanize(b);
