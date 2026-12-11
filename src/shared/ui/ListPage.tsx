import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, ListFilter, MoreHorizontal, Plus } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import { useSession } from '@/shared/auth/session';
import { downloadRows } from '@/shared/export/download';
import { printPage } from '@/shared/export/print';
import { scrapeTable } from '@/shared/export/scrape';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from './Button';
import { MenuButton, type MenuItem } from './MenuButton';
import type { Crumb } from './PageHeader';
import { useToast } from './Toast';

/**
 * UX-002-B — one list-page pattern for every register:
 *  - the title is a view selector ("All quotations ▾") bound to the page's existing status filter;
 *  - one primary "New …" button and a "More actions" menu (Import, Export list, Print list, Refresh);
 *  - extra filters live in a compact Filter popover in the table's first header cell;
 *  - a search icon in the table's last header cell (server search when the page has one, otherwise it
 *    narrows the rows shown);
 *  - a friendly empty state with the New button, and the page's pagination footer.
 * Pure presentation: the page keeps its own URL, data and permission logic.
 */

export interface ListView {
  value: string;
  label: string;
}

/** "All quotations", "Draft quotations", … for a status filter where '' means all. */
export function statusViews(
  noun: string,
  statuses: readonly string[],
  label: (s: string) => string = (s) => s,
  all = '',
): ListView[] {
  const n = noun.toLowerCase();
  return [
    { value: all, label: `All ${n}` },
    ...statuses.filter((s) => s !== all).map((s) => ({ value: s, label: `${label(s)} ${n}` })),
  ];
}

/** Views from a status filter's options ({ value: '', label: 'All statuses' } becomes "All <noun>"). */
export function optionViews(noun: string, options: { value: string; label: string }[]): ListView[] {
  const n = noun.toLowerCase();
  return options.map((o) => ({ value: o.value, label: o.value === '' ? `All ${n}` : `${o.label} ${n}` }));
}

export interface ListChrome {
  /** Plural noun of the list, e.g. "Quotations". */
  title: string;
  filters?: ReactNode;
  filterCount: number;
  /** True when a view, filter or search narrows the list. */
  narrowed: boolean;
  clearAll?: () => void;
  clearFilters?: () => void;
  search?: string;
  onSearch?: (q: string) => void;
  searchPlaceholder?: string;
  newButton?: ReactNode;
  /** The table draws its own card (false inside an existing card, e.g. a workspace tab). */
  framed: boolean;
  register: (table: RefObject<HTMLTableElement | null> | null, count: number) => void;
}

const ListContext = createContext<ListChrome | null>(null);

/** The list page's chrome, for the page's main table only (tables inside cells or dialogs get none). */
export function useListChrome(): ListChrome | null {
  return useContext(ListContext);
}
export const ListChromeReset = ({ children }: { children: ReactNode }) => (
  <ListContext.Provider value={null}>{children}</ListContext.Provider>
);

export function ListPage({
  title,
  description,
  crumbs,
  views,
  view,
  onView,
  viewLabel = 'Status',
  newLabel,
  onNew,
  newItems,
  actions,
  moreItems = [],
  onImport,
  importLabel = 'Import',
  exportName,
  filters,
  filterCount = 0,
  onClearFilters,
  search,
  onSearch,
  searchPlaceholder,
  level = 1,
  framed = true,
  children,
}: {
  title: string;
  description?: ReactNode;
  crumbs?: Crumb[];
  /** View selector options; the title becomes the selector. */
  views?: ListView[];
  view?: string;
  onView?: (v: string) => void;
  /** Accessible name of the view selector. */
  viewLabel?: string;
  /** "New quotation" — shown only when `onNew` is given (i.e. the user may create). */
  newLabel?: string;
  onNew?: () => void;
  /** Several kinds of new record: the New button becomes a menu (items the user may create only). */
  newItems?: MenuItem[];
  /** Rare extra buttons next to New (keep to one). */
  actions?: ReactNode;
  /** Page-specific entries at the top of the More menu. */
  moreItems?: MenuItem[];
  onImport?: () => void;
  importLabel?: string;
  /** Export file name; defaults to the title. */
  exportName?: string;
  /** Filter fields shown in the Filter popover. */
  filters?: ReactNode;
  /** How many filters are set (badge on the Filter button). */
  filterCount?: number;
  onClearFilters?: () => void;
  /** Server-side search; without it the search icon narrows the rows shown. */
  search?: string;
  onSearch?: (q: string) => void;
  searchPlaceholder?: string;
  /** 2 = a list section inside a workspace page (h2, smaller header). */
  level?: 1 | 2;
  /** False when the list sits inside an existing card. */
  framed?: boolean;
  children: ReactNode;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { principal } = useSession();
  const [table, setTable] = useState<{ ref: RefObject<HTMLTableElement | null> | null; count: number }>({
    ref: null,
    count: 0,
  });
  const [busy, setBusy] = useState(false);
  const register = useCallback(
    (ref: RefObject<HTMLTableElement | null> | null, count: number) =>
      setTable((t) => (t.ref === ref && t.count === count ? t : { ref, count })),
    [],
  );
  const defaultView = views?.[0]?.value;
  const viewNarrowed = !!views && view !== undefined && view !== defaultView;
  const narrowed = viewNarrowed || filterCount > 0 || !!search?.trim();
  const clearAll = useMemo(
    () =>
      onClearFilters || (viewNarrowed && onView) || (search && onSearch)
        ? () => {
            onClearFilters?.();
            if (viewNarrowed && onView && defaultView !== undefined) onView(defaultView);
            if (search && onSearch) onSearch('');
          }
        : undefined,
    [onClearFilters, viewNarrowed, onView, defaultView, search, onSearch],
  );
  const newButton = newItems?.length ? (
    newItems.length === 1 ? (
      <Button icon={<Plus aria-hidden="true" />} onClick={newItems[0]!.onSelect}>
        {newItems[0]!.label}
      </Button>
    ) : (
      <MenuButton
        label="New"
        variant="primary"
        icon={<Plus aria-hidden="true" className="size-4" />}
        items={newItems}
      />
    )
  ) : onNew ? (
    <Button icon={<Plus aria-hidden="true" />} onClick={onNew} aria-label={newLabel ?? 'New'}>
      {newLabel && newLabel !== 'New' ? (
        <>
          <span className="sm:hidden">New</span>
          <span className="hidden sm:inline">{newLabel}</span>
        </>
      ) : (
        'New'
      )}
    </Button>
  ) : null;
  const chrome = useMemo<ListChrome>(
    () => ({
      title,
      filters,
      filterCount,
      narrowed,
      clearAll,
      clearFilters: onClearFilters,
      search,
      onSearch,
      searchPlaceholder,
      // Worded apart from the header's New button so each control keeps a unique name.
      newButton: onNew ? (
        <Button size="sm" icon={<Plus aria-hidden="true" />} onClick={onNew}>
          {newLabel && /^new /i.test(newLabel) ? `Add the first ${newLabel.slice(4)}` : 'Add the first one'}
        </Button>
      ) : undefined,
      framed,
      register,
    }),
    [
      framed,
      title,
      filters,
      filterCount,
      narrowed,
      clearAll,
      onClearFilters,
      search,
      onSearch,
      searchPlaceholder,
      onNew,
      newLabel,
      register,
    ],
  );

  const exportAs = async (format: 'csv' | 'xlsx') => {
    if (!table.ref?.current) return;
    setBusy(true);
    try {
      const t = scrapeTable(table.ref.current);
      await downloadRows([t.header, ...t.rows], format, exportName ?? title);
    } catch {
      toast({ title: 'Export failed', body: 'Try again. If it keeps happening, tell support.' });
    } finally {
      setBusy(false);
    }
  };
  const more: MenuItem[] = [
    ...moreItems,
    ...(onImport ? [{ label: importLabel, onSelect: onImport }] : []),
    ...(table.ref && table.count > 0
      ? [
          { label: 'Export list (Excel)', onSelect: () => void exportAs('xlsx') },
          { label: 'Export list (CSV)', onSelect: () => void exportAs('csv') },
          {
            label: 'Print list',
            onSelect: () => void printPage(hasPermission(principal, 'master.company.view')),
          },
        ]
      : []),
    { label: 'Refresh list', onSelect: () => void queryClient.invalidateQueries({ refetchType: 'active' }) },
  ];

  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className={level === 1 ? 'space-y-4' : 'space-y-3'}>
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" data-print-hide="">
          <ol className="flex flex-wrap items-center gap-1 text-caption text-fg-muted">
            {crumbs.map((c, i) => (
              <li key={`${i}-${c.label}`} className="flex items-center gap-1">
                {i > 0 ? <ChevronRight aria-hidden="true" className="size-3" /> : null}
                {c.to ? (
                  <Link to={c.to} className="hover:text-fg hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <header className={clsx('space-y-1', !framed && 'px-5 pt-4')}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Heading
            className={clsx(
              'min-w-0 font-semibold tracking-tight text-fg',
              level === 1 ? 'text-[20px] leading-8 sm:text-[22px]' : 'text-[17px] leading-7',
            )}
          >
            {views && onView ? (
              <ViewSelect views={views} value={view ?? ''} onChange={onView} label={viewLabel} />
            ) : (
              title
            )}
          </Heading>
          <div className="flex shrink-0 items-center gap-2" data-print-hide="">
            {actions}
            {/* Without a table (e.g. a board view) the filters stay reachable from the header. */}
            {filters && !table.ref ? (
              <span className="rounded-lg border border-border bg-surface p-0.5">
                <FilterPopover filters={filters} count={filterCount} onClear={onClearFilters} />
              </span>
            ) : null}
            {newButton}
            <MenuButton
              label="More actions"
              ariaLabel="More actions"
              iconOnly
              chevron={false}
              busy={busy}
              icon={<MoreHorizontal aria-hidden="true" className="size-4" />}
              items={more}
            />
          </div>
        </div>
        {description ? <p className="max-w-3xl text-body-s text-fg-muted">{description}</p> : null}
      </header>
      <ListContext.Provider value={chrome}>{children}</ListContext.Provider>
    </div>
  );
}

/** The title as a native select: keyboard, screen reader and touch friendly; sized to its text. */
function ViewSelect({
  views,
  value,
  onChange,
  label,
}: {
  views: ListView[];
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <span className="relative -ml-2 inline-flex max-w-[calc(100%+0.5rem)] items-center">
      {/* The visible label; the select on top of it (transparent text) does the choosing. */}
      <span aria-hidden="true" className="truncate whitespace-pre rounded-lg py-0.5 pl-2 pr-8">
        {views.find((v) => v.value === value)?.label ?? views[0]?.label}
      </span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none rounded-lg bg-transparent py-0.5 pl-2 pr-8 text-transparent hover:bg-surface-muted/60"
      >
        {views.map((v) => (
          <option key={v.value} value={v.value} className="bg-surface text-fg">
            {v.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2 size-4 text-fg-muted"
        strokeWidth={2.5}
      />
    </span>
  );
}

/** Filter button + popover (position: fixed, so the table's scroll box never clips it). */
export function FilterPopover({
  filters,
  count,
  onClear,
}: {
  filters: ReactNode;
  count: number;
  onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number }>();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const place = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(340, window.innerWidth - 32);
    // Keep the whole panel on screen: lift it when little room is left below, then scroll the fields.
    const top = Math.max(12, Math.min(r.bottom + 6, window.innerHeight - 360));
    setPos({
      left: Math.max(16, Math.min(r.left, window.innerWidth - width - 16)),
      top,
      width,
      maxHeight: window.innerHeight - top - 12,
    });
  }, []);
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      // A field's own Escape (closing a combobox list) is handled first and stops there.
      if (e.key === 'Escape' && !e.defaultPrevented) {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  useEffect(() => {
    if (open && pos) panel.current?.querySelector<HTMLElement>('input,select,button')?.focus();
    // Focus once, when the panel first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, !!pos]);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={count ? `Filter (${count} set)` : 'Filter'}
        title="Filter"
        onClick={() => setOpen((o) => !o)}
        className={clsx(
          'relative grid size-8 place-items-center rounded-lg hover:bg-surface-muted hover:text-fg',
          count ? 'text-brand' : 'text-fg-muted',
        )}
        data-print-hide=""
      >
        <ListFilter aria-hidden="true" className="size-4" />
        {count ? (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-none text-brand-fg"
          >
            {count}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label="Filters"
          style={
            pos
              ? {
                  position: 'fixed',
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  maxHeight: pos.maxHeight,
                }
              : { display: 'none' }
          }
          className="z-40 flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface p-4 text-left normal-case tracking-normal text-fg shadow-2xl"
          data-print-hide=""
        >
          <div className="-mx-1 grid min-h-0 gap-3 overflow-y-auto px-1 pb-1 text-body-s font-normal">
            {filters}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
            {onClear ? (
              <Button size="sm" variant="ghost" onClick={onClear} disabled={!count}>
                Clear filters
              </Button>
            ) : (
              <span />
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/**
 * Small-screen summary inside a list cell (e.g. the customer and date under the number, the status under
 * the amount) for columns hidden below md. Left out of exports, which keep the full columns.
 */
export function MobileMeta({ children, className }: { children: ReactNode; className?: string }) {
  // Rendered only on small screens, so wide screens never hold a second copy of the text.
  const small = useSyncExternalStore(subscribeSmall, isSmall, () => false);
  if (!small) return null;
  return (
    <span className={clsx('mt-1 block text-caption text-fg-muted', className)} data-export-ignore="">
      {children}
    </span>
  );
}

const SMALL = '(max-width: 767.98px)';
const isSmall = () => typeof window !== 'undefined' && !!window.matchMedia?.(SMALL).matches;
function subscribeSmall(onChange: () => void) {
  const m = typeof window !== 'undefined' ? window.matchMedia?.(SMALL) : undefined;
  m?.addEventListener('change', onChange);
  return () => m?.removeEventListener('change', onChange);
}

/** Classes for the record number link in a list (brand colour, never wraps). */
export const numberLinkClass = 'whitespace-nowrap font-medium text-brand hover:underline';

/** Two or three mutually exclusive views of the same records (e.g. List / Board), as icon buttons. */
export function ViewToggle<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: string; icon: ReactNode }[];
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-border bg-surface p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={clsx(
            'grid size-8 place-items-center rounded-md [&_svg]:size-4',
            value === o.value ? 'bg-surface-muted text-fg' : 'text-fg-muted hover:text-fg',
          )}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
}
