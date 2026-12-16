import { Link, useRouterState } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NavGroup, NavItem } from '@/app/navigation';
import { isSettingsPath } from '@/app/settings-catalog';
import { Logo } from '@/shared/ui/Logo';

/** UI preference only (which menu groups are open). Never holds data; reads/writes are guarded. */
const OPEN_KEY = 'aenix.ui.nav-open';

type OpenState = Record<string, boolean>;

function readOpen(): OpenState {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(OPEN_KEY) ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter((e): e is [string, boolean] => typeof e[1] === 'boolean')
        .slice(0, 30),
    );
  } catch {
    return {};
  }
}

function writeOpen(state: OpenState) {
  try {
    window.localStorage.setItem(OPEN_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: the menu still works, it just does not remember */
  }
}

const isUnder = (path: string, to: string) => path === to || path.startsWith(`${to}/`);

/** The menu address the current page belongs to: the longest item address that contains it. */
export function activeNavTarget(groups: NavGroup[], path: string): string | undefined {
  let best: string | undefined;
  for (const g of groups)
    for (const it of g.items)
      if (!it.pending && isUnder(path, it.to) && (!best || it.to.length > best.length)) best = it.to;
  return best;
}

const slug = (label: string) => label.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

export function Sidebar({
  groups,
  footerItems = [],
  collapsed,
  onNavigate,
}: {
  groups: NavGroup[];
  footerItems?: NavItem[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const all = [...groups, { label: 'footer', items: footerItems }];
  const has = (to: string) => all.some((g) => g.to === to || g.items.some((i) => i.to === to));
  // A master or settings screen with no menu entry of its own lights up "Masters" or "Settings".
  const active =
    activeNavTarget(all, path) ??
    (has('/data') && /^\/(data|masters)(\/|$)/.test(path)
      ? '/data'
      : has('/settings') && isSettingsPath(path)
        ? '/settings'
        : undefined);
  const [open, setOpen] = useState<OpenState>(readOpen);
  const holder = groups.find((g) => g.icon && !g.to && g.items.some((it) => it.to === active))?.label;
  const isOpen = (label: string) => open[label] ?? label === holder;
  // Opening a page from elsewhere (search, a link) reveals its group even if it was closed before.
  const [seenHolder, setSeenHolder] = useState(holder);
  if (seenHolder !== holder) {
    setSeenHolder(holder);
    if (holder && open[holder] === false) setOpen({ ...open, [holder]: true });
  }
  const toggle = (label: string) => {
    const next = { ...open, [label]: !isOpen(label) };
    writeOpen(next);
    setOpen(next);
  };

  return (
    <div className="flex h-full flex-col">
      <div className={clsx('flex h-16 shrink-0 items-center gap-2 px-4', collapsed && 'justify-center px-2')}>
        {collapsed ? (
          <Link
            to="/home"
            aria-label="AENIX home"
            className="grid size-9 place-items-center overflow-hidden rounded-lg"
          >
            <Logo height={22} className="max-w-none -translate-x-[3px] [clip-path:inset(0_62%_0_0)]" />
          </Link>
        ) : (
          <Link to="/home" aria-label="AENIX home" className="rounded-md">
            <Logo height={34} />
          </Link>
        )}
      </div>
      <nav
        aria-label="Main"
        className={clsx(
          'flex-1 overflow-y-auto pb-4 pt-1',
          collapsed ? 'space-y-1 px-2' : 'space-y-0.5 px-3',
        )}
      >
        {groups.map((g) =>
          g.icon ? (
            collapsed ? (
              <RailModule key={g.label} group={g} active={active} onNavigate={onNavigate} />
            ) : (
              <Module
                key={g.label}
                group={g}
                active={active}
                open={isOpen(g.label)}
                onToggle={() => toggle(g.label)}
                onNavigate={onNavigate}
              />
            )
          ) : g.collapsible && !collapsed ? (
            <CollapsibleGroup key={g.label} group={g} onNavigate={onNavigate} />
          ) : (
            <div key={g.label} className="pt-4 first:pt-0">
              <p
                className={clsx(
                  'mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted',
                  collapsed && 'sr-only',
                )}
              >
                {g.label}
              </p>
              <ul className="space-y-0.5">
                {g.items.map((it) => (
                  <li key={it.to}>
                    <IconLink item={it} collapsed={collapsed} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </nav>
      {footerItems.length ? (
        <div className="space-y-0.5 border-t border-border-subtle px-3 py-3">
          {footerItems.map((it) => (
            <IconLink key={it.to} item={it} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A top-level module: a single link (Home, Reports…) or an expandable group of text-only children. */
function Module({
  group,
  active,
  open,
  onToggle,
  onNavigate,
}: {
  group: NavGroup;
  active: string | undefined;
  open: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}) {
  const Icon = group.icon!;
  if (group.to) {
    const on = active === group.to;
    return (
      <Link
        to={group.to}
        onClick={onNavigate}
        aria-current={on ? 'page' : undefined}
        className={clsx(
          'flex h-10 items-center gap-3 rounded-lg px-2.5 text-body-s font-medium transition-colors',
          on ? 'bg-brand text-brand-fg' : 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
        )}
      >
        <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
        <span className="min-w-0 flex-1 truncate">{group.label}</span>
      </Link>
    );
  }
  const id = `nav-${slug(group.label)}`;
  const holds = group.items.some((it) => it.to === active);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={clsx(
          'flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-body-s font-medium transition-colors hover:bg-surface-muted hover:text-fg',
          holds ? 'text-fg' : 'text-fg-secondary',
        )}
      >
        <Icon
          aria-hidden="true"
          className={clsx('size-[18px] shrink-0', holds && 'text-brand')}
          strokeWidth={1.8}
        />
        <span className="min-w-0 flex-1 truncate">{group.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={clsx('size-4 shrink-0 text-fg-muted transition-transform', !open && '-rotate-90')}
        />
      </button>
      <ul id={id} hidden={!open} className="mb-1 mt-0.5 space-y-0.5">
        {group.items.map((it) => (
          <li key={it.to}>
            <ChildLink item={it} on={it.to === active} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Text-only child item; a "+" appears on hover/focus when the screen has its own new-record form. */
function ChildLink({ item, on, onNavigate }: { item: NavItem; on: boolean; onNavigate?: () => void }) {
  return (
    <div className="group/item relative">
      <Link
        to={item.to}
        onClick={onNavigate}
        aria-current={on ? 'page' : undefined}
        className={clsx(
          'flex h-8 items-center rounded-lg pl-[42px] pr-9 text-body-s transition-colors',
          on
            ? 'bg-brand font-medium text-brand-fg'
            : 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
        )}
      >
        <span className="min-w-0 truncate">{item.label}</span>
      </Link>
      {item.create ? (
        <Link
          to={item.create.to}
          onClick={onNavigate}
          aria-label={item.create.label}
          title={item.create.label}
          className={clsx(
            'absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md opacity-0 transition-opacity',
            'focus-visible:opacity-100 group-hover/item:opacity-100 [@media(hover:none)]:opacity-100',
            on
              ? 'text-brand-fg hover:bg-white/20'
              : 'border border-border bg-surface text-fg-secondary hover:border-brand hover:text-brand',
          )}
        >
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
        </Link>
      ) : null}
    </div>
  );
}

/** Collapsed rail: icon with its label underneath; a module with children opens a flyout. */
function RailModule({
  group,
  active,
  onNavigate,
}: {
  group: NavGroup;
  active: string | undefined;
  onNavigate?: () => void;
}) {
  const Icon = group.icon!;
  const holds = group.items.some((it) => it.to === active);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const path = useRouterState({ select: (st) => st.location.pathname });
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    if (open) setOpen(false);
  }

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setPos({ top: Math.max(8, Math.min(r.top, window.innerHeight - 360)), left: r.right + 8 });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cls = (on: boolean) =>
    clsx(
      'flex w-full flex-col items-center gap-1 rounded-lg px-0.5 py-2 text-center text-[10.5px] font-medium leading-[13px] transition-colors',
      on ? 'bg-brand text-brand-fg' : 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
    );
  if (group.to)
    return (
      <Link
        to={group.to}
        onClick={onNavigate}
        aria-current={active === group.to ? 'page' : undefined}
        className={cls(active === group.to)}
      >
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
        <span className="line-clamp-2 w-full break-words">{group.label}</span>
      </Link>
    );
  const id = `rail-${slug(group.label)}`;
  return (
    <div>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={clsx(cls(false), holds && 'bg-brand-subtle text-brand')}
      >
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
        <span className="line-clamp-2 w-full break-words">{group.label}</span>
      </button>
      {open ? (
        <div
          ref={panel}
          id={id}
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 w-60 rounded-xl border border-border-subtle bg-surface p-2 shadow-2xl"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((it) => (
              <li key={it.to}>
                <ChildLinkCompact item={it} on={it.to === active} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ChildLinkCompact({ item, on, onNavigate }: { item: NavItem; on: boolean; onNavigate?: () => void }) {
  return (
    <div className="group/item relative">
      <Link
        to={item.to}
        onClick={onNavigate}
        aria-current={on ? 'page' : undefined}
        className={clsx(
          'flex h-8 items-center rounded-lg px-2.5 pr-9 text-body-s',
          on
            ? 'bg-brand font-medium text-brand-fg'
            : 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
        )}
      >
        <span className="min-w-0 truncate">{item.label}</span>
      </Link>
      {item.create ? (
        <Link
          to={item.create.to}
          onClick={onNavigate}
          aria-label={item.create.label}
          title={item.create.label}
          className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md border border-border bg-surface text-fg-secondary hover:border-brand hover:text-brand"
        >
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
        </Link>
      ) : null}
    </div>
  );
}

/** Prototype and portal menus: items with icons under a small section label. */
function IconLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  if (item.pending)
    return (
      <span
        aria-disabled="true"
        title={collapsed ? `${item.label} (coming soon)` : undefined}
        className={clsx(
          'flex h-9 cursor-default items-center gap-3 rounded-lg px-2.5 text-body-s font-medium text-fg-muted',
          collapsed && 'justify-center px-0',
        )}
      >
        <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
        <span className={clsx('min-w-0 flex-1 truncate', collapsed && 'sr-only')}>{item.label}</span>
        <span
          className={clsx(
            'rounded-full bg-surface-muted px-1.5 text-[10px] font-semibold',
            collapsed && 'sr-only',
          )}
        >
          Soon
        </span>
      </span>
    );
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={item.label}
      activeOptions={{ exact: item.to === '/portal' || item.to === '/vendor-portal' }}
      className={clsx(
        'group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-body-s font-medium text-fg-secondary transition-colors',
        'hover:bg-surface-muted hover:text-fg',
        'data-[status=active]:bg-brand-subtle data-[status=active]:text-brand',
        collapsed && 'justify-center px-0',
      )}
    >
      <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
      <span className={clsx('min-w-0 flex-1 truncate', collapsed && 'sr-only')}>{item.label}</span>
    </Link>
  );
}

/** A secondary prototype menu group that opens on demand (open by default when it holds the current page). */
function CollapsibleGroup({ group, onNavigate }: { group: NavGroup; onNavigate?: () => void }) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const holdsCurrent = group.items.some((it) => isUnder(path, it.to));
  const [open, setOpen] = useState(holdsCurrent);
  const id = `nav-${slug(group.label)}`;
  const shown = open || holdsCurrent;
  return (
    <div className="pt-4">
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mb-1.5 flex w-full items-center justify-between gap-1 rounded-md px-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted hover:text-fg"
      >
        <span className="truncate">{group.label}</span>
        <ChevronRight
          aria-hidden="true"
          className={clsx('size-3.5 shrink-0 transition-transform', shown && 'rotate-90')}
        />
      </button>
      <ul id={id} hidden={!shown} className="space-y-0.5">
        {group.items.map((it) => (
          <li key={it.to}>
            <IconLink item={it} collapsed={false} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  );
}
