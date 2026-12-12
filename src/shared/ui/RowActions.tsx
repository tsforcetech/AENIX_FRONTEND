import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import {
  Ban,
  Copy,
  Download,
  Eye,
  Loader2,
  MoreHorizontal,
  Pencil,
  Power,
  Printer,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cloneElement, isValidElement, type ReactElement, type ReactNode, type SVGProps } from 'react';
import { MenuButton, type MenuItem } from './MenuButton';

/**
 * Compact icon actions for a list row (UX-003). Every action is a 32px icon button named
 * "<Action> <record>" (aria-label and tooltip), destructive ones turn red on hover, and clicks never reach
 * the row (no row navigation). Order is fixed: Open, Edit, Print, others, destructive last. A row with
 * more than four actions shows the first three and a "⋯" menu with the rest.
 */
export type RowActionKind =
  | 'open'
  | 'edit'
  | 'print'
  | 'copy'
  | 'download'
  | 'activate'
  | 'deactivate'
  | 'approve'
  | 'reject'
  | 'retry'
  /** Any other action: pass `verb` and `icon`. */
  | 'other'
  | 'cancel'
  | 'remove'
  | 'delete';

const META: Record<RowActionKind, { verb: string; icon: ReactElement; rank: number; danger?: boolean }> = {
  open: { verb: 'Open', icon: <Eye />, rank: 0 },
  edit: { verb: 'Edit', icon: <Pencil />, rank: 1 },
  print: { verb: 'Print', icon: <Printer />, rank: 2 },
  copy: { verb: 'Copy', icon: <Copy />, rank: 3 },
  download: { verb: 'Download', icon: <Download />, rank: 3 },
  approve: { verb: 'Approve', icon: <ThumbsUp />, rank: 4 },
  reject: { verb: 'Reject', icon: <ThumbsDown />, rank: 5 },
  retry: { verb: 'Retry', icon: <RotateCcw />, rank: 4 },
  other: { verb: 'Action', icon: <MoreHorizontal />, rank: 4 },
  activate: { verb: 'Activate', icon: <Power />, rank: 6 },
  deactivate: { verb: 'Deactivate', icon: <Ban />, rank: 8, danger: true },
  cancel: { verb: 'Cancel', icon: <XCircle />, rank: 8, danger: true },
  remove: { verb: 'Remove', icon: <Trash2 />, rank: 9, danger: true },
  delete: { verb: 'Delete', icon: <Trash2 />, rank: 9, danger: true },
};

export interface RowAction {
  kind: RowActionKind;
  /** Verb override, e.g. "Reactivate" for kind 'activate'. */
  verb?: string;
  /** Full accessible name override (defaults to "<verb> <record>"). */
  label?: string;
  icon?: ReactElement;
  onClick?: () => void;
  /** Navigate instead (TanStack route path + params). */
  to?: string;
  params?: Record<string, string>;
  /** Search parameters for `to`, e.g. `{ edit: true }` to open the detail page's editor (UX-006). */
  search?: Record<string, unknown>;
  busy?: boolean;
  disabled?: boolean;
  /** Overrides the red-on-hover default of destructive kinds. */
  danger?: boolean;
  /**
   * A ready-made control rendered in this action's place (e.g. the row's Print button, which carries its
   * own permission check and dialog). Never moved into the "More" menu.
   */
  node?: ReactNode;
}

const iconClasses = (danger?: boolean) =>
  clsx(
    'relative grid size-8 shrink-0 place-items-center rounded-lg text-fg-muted transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4',
    // Tooltip for keyboard focus (hover shows the native title): CSS only, so it adds no text to the row.
    'after:pointer-events-none after:absolute after:right-full after:top-1/2 after:z-30 after:mr-1.5 after:hidden',
    'after:-translate-y-1/2 after:whitespace-nowrap after:rounded-md after:bg-fg after:px-2 after:py-1',
    'after:text-caption after:font-medium after:text-surface after:shadow-md after:content-[attr(data-tip)]',
    'focus-visible:after:block',
    danger ? 'hover:bg-danger-subtle hover:text-danger' : 'hover:bg-surface-muted hover:text-fg',
  );

function sized(icon: ReactNode) {
  return isValidElement<SVGProps<SVGSVGElement>>(icon)
    ? cloneElement(icon, { 'aria-hidden': true, focusable: false } as SVGProps<SVGSVGElement>)
    : icon;
}

/** One 32px icon button (or link) with its accessible name and tooltip. */
export function IconAction({
  icon,
  label,
  onClick,
  to,
  params,
  search,
  busy,
  disabled,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  to?: string;
  params?: Record<string, string>;
  search?: Record<string, unknown>;
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  const content = busy ? <Loader2 aria-hidden="true" className="animate-spin" /> : sized(icon);
  if (to && !disabled)
    return (
      <Link
        to={to as never}
        params={params as never}
        search={search as never}
        aria-label={label}
        title={label}
        data-tip={label}
        className={iconClasses(danger)}
        onClick={(e) => e.stopPropagation()}
      >
        {content}
      </Link>
    );
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-tip={label}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={iconClasses(danger)}
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClick?.();
      }}
    >
      {content}
    </button>
  );
}

export function sortRowActions(actions: RowAction[]): RowAction[] {
  return actions
    .map((a, i) => ({ a, i }))
    .sort((x, y) => META[x.a.kind].rank - META[y.a.kind].rank || x.i - y.i)
    .map((x) => x.a);
}

export function RowActions({
  record,
  actions,
  children,
  className,
}: {
  /** Record number or name used in every action's name ("Edit DEMO-CUS-001"). */
  record: string;
  actions: readonly (RowAction | false | null | undefined | '' | 0)[];
  /** Extra controls rendered before the overflow menu (e.g. a Print button with its own logic). */
  children?: ReactNode;
  className?: string;
}) {
  const list = sortRowActions(actions.filter(Boolean) as RowAction[]);
  const name = (a: RowAction) => a.label ?? `${a.verb ?? META[a.kind].verb} ${record}`;
  // A ready-made control (Print) cannot live in a menu: it always stays visible (its rank keeps it in front).
  const cut = Math.max(3, list.filter((a) => a.node).length);
  const visible = list.length > 4 ? list.slice(0, cut) : list;
  const overflow = list.length > 4 ? list.slice(cut) : [];
  const items: MenuItem[] = overflow.map((a) => ({
    label: a.verb ?? META[a.kind].verb,
    onSelect: () => a.onClick?.(),
    disabled: a.disabled || a.busy || !a.onClick,
    danger: a.danger ?? META[a.kind].danger,
  }));
  return (
    <div
      role="presentation"
      className={clsx('flex flex-nowrap items-center justify-end gap-0.5', className)}
      onClick={(e) => e.stopPropagation()}
      data-print-hide=""
      data-export-ignore=""
    >
      {visible.map((a, i) =>
        a.node ? (
          <span key={`${a.kind}-node-${i}`} className="contents">
            {a.node}
          </span>
        ) : (
          <IconAction
            key={`${a.kind}-${name(a)}`}
            icon={a.icon ?? META[a.kind].icon}
            label={name(a)}
            onClick={a.onClick}
            to={a.to}
            params={a.params}
            search={a.search}
            busy={a.busy}
            disabled={a.disabled}
            danger={a.danger ?? META[a.kind].danger}
          />
        ),
      )}
      {children}
      {items.length ? (
        <MenuButton
          label="More"
          ariaLabel={`More actions for ${record}`}
          iconOnly
          chevron={false}
          variant="ghost"
          size="sm"
          icon={<MoreHorizontal aria-hidden="true" />}
          items={items}
        />
      ) : null}
    </div>
  );
}

/**
 * The standard trailing "Actions" column of a list (UX-006): every row's actions in one RowActions cluster.
 * Always visible (also on phones, where the other columns collapse), never part of the row's click target.
 */
export function actionsColumn<T>(
  record: (row: T) => string,
  actions: (row: T) => readonly (RowAction | false | null | undefined | '' | 0)[],
) {
  return {
    key: 'actions',
    header: (
      <span className="sr-only" data-export-ignore="">
        Actions
      </span>
    ),
    align: 'right' as const,
    className: 'w-px whitespace-nowrap py-2',
    cell: (row: T) => {
      const list = actions(row).filter(Boolean);
      return list.length ? <RowActions record={record(row)} actions={list} /> : null;
    },
  };
}
