import clsx from 'clsx';
import { ChevronLeft, ChevronRight, FileDown, Inbox, Search, SearchX, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { downloadRows } from '@/shared/export/download';
import { scrapeTable, visibleText } from '@/shared/export/scrape';
import { Button } from './Button';
import { FilterPopover, ListChromeReset, useListChrome } from './ListPage';
import { SearchInput } from './SearchInput';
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
  const list = useListChrome();
  const count = rows?.length ?? 0;
  useEffect(() => {
    if (!list) return;
    list.register(tableRef, count);
    return () => list.register(null, 0);
  }, [list, count]);
  // Search: the page's server search when it has one, otherwise a filter over the rows shown.
  const [searching, setSearching] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [hiddenAll, setHiddenAll] = useState(false);
  const serverSearch = !!list?.onSearch;
  const query = serverSearch ? (list?.search ?? '') : localQuery;
  const searchOpen = !!list && (searching || !!query);
  useEffect(() => {
    const body = tableRef.current?.tBodies[0];
    if (!list || serverSearch || !body) return;
    const q = localQuery.trim().toLowerCase();
    let shown = 0;
    for (const tr of Array.from(body.rows)) {
      const hide = !!q && !visibleText(tr).toLowerCase().includes(q);
      tr.hidden = hide;
      if (!hide) shown += 1;
    }
    setHiddenAll(!!q && shown === 0 && body.rows.length > 0);
  }, [list, serverSearch, localQuery, rows]);

  if (error) {
    return (
      <div
        className={clsx(
          list?.framed ? 'rounded-xl border border-border-subtle bg-surface p-5 shadow-card' : 'p-5',
        )}
      >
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
  const lead = !!list?.filters;
  // A trailing Print or Actions column (UX-003/UX-006) also hosts the search button in its header cell.
  const isUtilityCol = (c?: Column<T>) => c?.key === 'print' || c?.key === 'actions';
  const lastIsPrint = isUtilityCol(columns[columns.length - 1]);
  const tail = !!list && !lastIsPrint;
  const span = columns.length + (lead ? 1 : 0) + (tail ? 1 : 0);
  const searchButton = list ? (
    <button
      type="button"
      aria-label={searchOpen ? 'Close search' : `Search ${list.title.toLowerCase()}`}
      aria-expanded={searchOpen}
      title="Search"
      onClick={() => {
        if (searchOpen) {
          setSearching(false);
          if (serverSearch) list.onSearch?.('');
          else setLocalQuery('');
        } else setSearching(true);
      }}
      className={clsx(
        'grid size-8 place-items-center rounded-lg hover:bg-surface-muted hover:text-fg',
        query ? 'text-brand' : 'text-fg-muted',
      )}
      data-print-hide=""
    >
      {searchOpen ? (
        <X aria-hidden="true" className="size-4" />
      ) : (
        <Search aria-hidden="true" className="size-4" />
      )}
    </button>
  ) : null;
  const utility = 'w-9 px-1 py-1.5 first:pl-2 last:pr-2 md:w-10 md:px-2 md:first:pl-3 md:last:pr-3';
  const printCell = (c: Column<T>) =>
    // Row print icons show on hover / focus where a pointer can hover; always on touch screens.
    list && c.key === 'print'
      ? '[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-focus-visible:opacity-100'
      : undefined;
  const isEmpty = !loading && rows?.length === 0;
  // A table inside a page section with nothing in it: no column headers over a blank space, just
  // one short line saying what will appear here and what to do (owner: "blank part very difficult").
  if (isEmpty && !list && !hiddenAll)
    return (
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-border px-4 py-3"
        aria-label={caption}
        role="region"
      >
        <Inbox aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
        <p className="min-w-0 flex-1 text-body-s">
          <span className="font-medium text-fg">{emptyTitle}</span>
          {emptyDescription ? <span className="text-fg-muted"> — {emptyDescription}</span> : null}
        </p>
        {emptyAction ? <div className="shrink-0">{emptyAction}</div> : null}
        {footer}
      </div>
    );
  return (
    <ListChromeReset>
      <div
        className={clsx(
          list?.framed && 'overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-card',
        )}
      >
        {exportName && !list && rows?.length ? <ListExport name={exportName} table={tableRef} /> : null}
        {/* Focusable so keyboard users can scroll wide tables (WCAG 2.1.1). */}
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
          <table ref={tableRef} className="w-full border-collapse text-left text-body-s">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-border-subtle bg-canvas/60">
                {lead ? (
                  <th scope="col" className={utility}>
                    <span className="sr-only" data-export-ignore="">
                      Filter
                    </span>
                    <FilterPopover
                      filters={list?.filters}
                      count={list?.filterCount ?? 0}
                      onClear={list?.clearFilters}
                    />
                  </th>
                ) : null}
                {columns.map((c, i) => (
                  <th
                    key={c.key}
                    scope="col"
                    className={clsx(
                      'py-2.5 text-caption font-medium uppercase tracking-wide text-fg-muted',
                      list ? 'px-3 md:whitespace-nowrap md:px-4' : 'whitespace-nowrap px-4',
                      !lead && i === 0 && 'pl-5',
                      !tail && i === columns.length - 1 && 'pr-5',
                      c.align === 'right' && 'text-right',
                      c.hideOnMobile && 'hidden md:table-cell',
                      list && c.key === 'print' && 'w-12 py-1.5 pr-3',
                      list && c.key === 'actions' && 'w-px py-1.5 pr-3',
                    )}
                  >
                    {list && isUtilityCol(c) ? (
                      <span className="flex items-center justify-end">
                        {c.header}
                        {searchButton}
                      </span>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
                {tail ? (
                  <th scope="col" className={clsx(utility, 'text-right')}>
                    <span className="sr-only" data-export-ignore="">
                      Search
                    </span>
                    <span className="flex justify-end">{searchButton}</span>
                  </th>
                ) : null}
              </tr>
              {searchOpen ? (
                <tr className="border-b border-border-subtle" data-print-hide="">
                  <th colSpan={span} scope="colgroup" className="px-3 py-2 font-normal normal-case">
                    <ListSearch
                      label={`Search ${list?.title.toLowerCase() ?? 'list'}`}
                      placeholder={list?.searchPlaceholder ?? `Search ${list?.title.toLowerCase() ?? ''}…`}
                      value={query}
                      onChange={(v) => (serverSearch ? list?.onSearch?.(v) : setLocalQuery(v))}
                      onClose={() => setSearching(false)}
                    />
                  </th>
                </tr>
              ) : null}
            </thead>
            <tbody aria-busy={loading || undefined}>
              {loading && !rows
                ? Array.from({ length: 5 }, (_, i) => (
                    <tr key={i} className="border-b border-border-subtle last:border-0">
                      {lead ? <td className={utility} /> : null}
                      {columns.map((c, ci) => (
                        <td
                          key={c.key}
                          className={clsx(
                            'px-4 py-4',
                            !lead && ci === 0 && 'pl-5',
                            !tail && ci === columns.length - 1 && 'pr-5',
                            c.hideOnMobile && 'hidden md:table-cell',
                          )}
                        >
                          <div className="h-3.5 w-full max-w-32 animate-pulse rounded bg-surface-muted" />
                        </td>
                      ))}
                      {tail ? <td className={utility} /> : null}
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
                        'group border-b border-border-subtle align-top transition-colors last:border-0',
                        onRowClick &&
                          'cursor-pointer hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg',
                        !onRowClick && list && 'hover:bg-canvas/60',
                        loading && 'opacity-60',
                      )}
                    >
                      {lead ? <td className={utility} /> : null}
                      {columns.map((c, ci) => (
                        <td
                          key={c.key}
                          className={clsx(
                            list ? 'px-3 py-3 md:px-4' : 'px-4 py-3.5',
                            !lead && ci === 0 && 'pl-5',
                            !tail && ci === columns.length - 1 && 'pr-5',
                            c.align === 'right' && 'text-right tabular-nums',
                            c.hideOnMobile && 'hidden md:table-cell',
                            c.className,
                            printCell(c),
                          )}
                        >
                          {c.cell(row)}
                        </td>
                      ))}
                      {tail ? <td className={utility} /> : null}
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {hiddenAll ? (
          <div className="flex flex-col items-center gap-2 px-5 py-10 text-center" role="status">
            <SearchX aria-hidden="true" className="size-5 text-fg-muted" />
            <p className="text-body-s text-fg-muted">No rows on this page match “{localQuery.trim()}”.</p>
          </div>
        ) : null}
        {isEmpty ? (
          <EmptyState
            title={emptyTitle}
            description={
              list?.narrowed ? 'Nothing matches this view, search or these filters.' : emptyDescription
            }
            action={
              list?.narrowed ? (
                list.clearAll ? (
                  <Button size="sm" variant="secondary" onClick={list.clearAll}>
                    Show everything
                  </Button>
                ) : null
              ) : (
                (emptyAction ?? list?.newButton)
              )
            }
          />
        ) : null}
        {isEmpty && list ? null : footer}
      </div>
    </ListChromeReset>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-14 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-surface-muted text-fg-muted">
        <Inbox aria-hidden="true" className="size-5" />
      </span>
      <p className="font-medium text-fg">{title}</p>
      {description ? <div className="max-w-md text-body-s text-fg-muted">{description}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** The search row under the table header: debounced; Escape clears, a second Escape closes. */
function ListSearch({
  label,
  placeholder,
  value,
  onChange,
  onClose,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('input')?.focus();
  }, []);
  useEffect(() => {
    const el = ref.current;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !value) onClose();
    };
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, [value, onClose]);
  return (
    <div ref={ref} role="search">
      <SearchInput
        label={label}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        className="sm:max-w-sm"
      />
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
