import clsx from 'clsx';
import { ChevronLeft, ChevronRight, FileDown, Inbox } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { downloadRows } from '@/shared/export/download';
import { scrapeTable } from '@/shared/export/scrape';
import { Button } from './Button';
import { MenuButton } from './MenuButton';
import { StatusMessage } from './StatusMessage';
import { useToast } from './Toast';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
  /** Hide below the md breakpoint to keep mobile tables readable. */
  hideOnMobile?: boolean;
}

interface DataTableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  error?: unknown;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  /** Call to action under the empty state, e.g. a "New …" button. */
  emptyAction?: ReactNode;
  /** Offers a "Try again" button on the load error. */
  onRetry?: () => void;
  /** Accessible name of a clickable row (defaults to the text of its first cell). */
  rowLabel?: (row: T) => string;
  footer?: ReactNode;
  /** Offers "Export list" (Excel / CSV of the rows shown) and names the file `<exportName>-<yyyymmdd>`. */
  exportName?: string;
}

/** Clicks on a link, button or field inside a row act on that control, not on the row. */
const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[role="button"],[role="combobox"]';
const fromControl = (e: MouseEvent | KeyboardEvent) =>
  e.target instanceof Element && e.target !== e.currentTarget && !!e.target.closest(INTERACTIVE);

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  onRowClick,
  loading,
  error,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  onRetry,
  rowLabel,
  footer,
  exportName,
}: DataTableProps<T>) {
  const tableRef = useRef<HTMLTableElement>(null);
  if (error) {
    return (
      <div className="p-5">
        <StatusMessage
          kind="error"
          title="Could not load records"
          description="Check your connection and try again. If it keeps happening, tell support the time of the error."
          action={
            onRetry ? (
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Try again
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }
  return (
    <div>
      {exportName && rows?.length ? <ListExport name={exportName} table={tableRef} /> : null}
      {/* Focusable so keyboard users can scroll wide tables (WCAG 2.1.1). */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table ref={tableRef} className="w-full border-collapse text-left text-body-s">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border-subtle bg-canvas/60">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={clsx(
                    'whitespace-nowrap px-4 py-2.5 text-caption font-medium uppercase tracking-wide text-fg-muted first:pl-5 last:pr-5',
                    c.align === 'right' && 'text-right',
                    c.hideOnMobile && 'hidden md:table-cell',
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody aria-busy={loading || undefined}>
            {loading && !rows
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b border-border-subtle last:border-0">
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={clsx(
                          'px-4 py-4 first:pl-5 last:pr-5',
                          c.hideOnMobile && 'hidden md:table-cell',
                        )}
                      >
                        <div className="h-3.5 w-full max-w-32 animate-pulse rounded bg-surface-muted" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows?.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={
                      onRowClick
                        ? (e) => {
                            if (!fromControl(e)) onRowClick(row);
                          }
                        : undefined
                    }
                    // Keyboard users reach and open clickable rows with Tab + Enter (WCAG 2.1.1).
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={onRowClick && rowLabel ? rowLabel(row) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                              e.preventDefault();
                              onRowClick(row);
                            }
                          }
                        : undefined
                    }
                    className={clsx(
                      'border-b border-border-subtle align-top transition-colors last:border-0',
                      onRowClick &&
                        'cursor-pointer hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg',
                      loading && 'opacity-60',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={clsx(
                          'px-4 py-3.5 first:pl-5 last:pr-5',
                          c.align === 'right' && 'text-right tabular-nums',
                          c.hideOnMobile && 'hidden md:table-cell',
                          c.className,
                        )}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
      {!loading && rows?.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-surface-muted text-fg-muted">
            <Inbox aria-hidden="true" className="size-5" />
          </span>
          <p className="font-medium text-fg">{emptyTitle}</p>
          {emptyDescription ? <p className="max-w-sm text-body-s text-fg-muted">{emptyDescription}</p> : null}
          {emptyAction ? <div className="mt-2">{emptyAction}</div> : null}
        </div>
      ) : null}
      {footer}
    </div>
  );
}

/** Excel / CSV of the rows currently shown in a list (what this user sees, nothing more). */
function ListExport({ name, table }: { name: string; table: RefObject<HTMLTableElement | null> }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = async (format: 'csv' | 'xlsx') => {
    if (!table.current) return;
    setBusy(true);
    try {
      const t = scrapeTable(table.current);
      await downloadRows([t.header, ...t.rows], format, name);
    } catch {
      toast({ title: 'Export failed', body: 'Try again. If it keeps happening, tell support.' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex justify-end px-5 pt-3" data-print-hide="">
      <MenuButton
        label="Export list"
        size="sm"
        variant="ghost"
        busy={busy}
        icon={<FileDown aria-hidden="true" className="size-4" />}
        items={[
          { label: 'Excel (.xlsx)', onSelect: () => void run('xlsx') },
          { label: 'CSV', onSelect: () => void run('csv') },
        ]}
      />
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-5 py-3 text-caption text-fg-muted">
      <span className="tabular-nums">
        Showing {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="grid size-8 place-items-center rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <span className="px-2 tabular-nums text-fg">
          {page} / {pages}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
          className="grid size-8 place-items-center rounded-md border border-border bg-surface hover:bg-surface-muted disabled:opacity-40"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
