import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import clsx from 'clsx';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { useSignOut, type SessionPrincipal } from '@/shared/auth/session';
import { Avatar } from '@/shared/ui/Avatar';
import { formatRelative } from '@/shared/utils/format';
import { protoDb, useProtoDb } from '@/prototype/store';
import { PROTO_TODAY } from '@/prototype/seed';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { usePopover } from './usePopover';

export interface QuickCreate {
  label: string;
  to: string;
  /** Heading in the "+" menu (Sales, Purchases, Operations, Accountant). */
  group: string;
}

const iconBtn =
  'grid size-10 place-items-center rounded-lg text-fg-secondary hover:bg-surface-muted hover:text-fg';

function Notifications({ principal }: { principal: SessionPrincipal }) {
  const { open, setOpen, ref } = usePopover();
  const all = useProtoDb((db) => db.notifications);
  // Prototype notifications are internal staff events: portal users must never see them.
  const items = principal.actorType === 'staff' ? all : [];
  const unread = items.filter((n) => !n.read).length;
  const markAll = () =>
    protoDb.update((db) => ({ ...db, notifications: db.notifications.map((n) => ({ ...n, read: true })) }));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={clsx(iconBtn, 'relative')}
      >
        <Bell aria-hidden="true" className="size-5" strokeWidth={1.8} />
        {unread ? (
          <span
            aria-hidden="true"
            className="absolute right-2 top-2 size-2 rounded-full bg-brand ring-2 ring-surface"
          />
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <p className="text-body-s font-semibold">Notifications</p>
            <button
              type="button"
              onClick={markAll}
              className="text-caption font-medium text-brand hover:underline"
            >
              Mark all as read
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-body-s text-fg-muted">No notifications</p>
          ) : null}
          <ul className="max-h-96 overflow-y-auto">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  to={n.href ?? '/home'}
                  onClick={() => setOpen(false)}
                  className="flex gap-3 border-b border-border-subtle px-4 py-3 last:border-0 hover:bg-canvas"
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'mt-1.5 size-2 shrink-0 rounded-full',
                      n.read ? 'bg-transparent' : 'bg-brand',
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block text-body-s font-medium text-fg">{n.title}</span>
                    <span className="block text-caption text-fg-muted">{n.body}</span>
                    <span className="mt-0.5 block text-[11px] text-fg-muted">
                      {formatRelative(n.at, `${PROTO_TODAY}T18:00:00+04:00`)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Global "+" menu: every new-record form the user may open, grouped by module. */
function CreateMenu({ items }: { items: QuickCreate[] }) {
  const { open, setOpen, ref } = usePopover();
  if (!items.length) return null;
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Quick add"
        title="Quick add"
        onClick={() => setOpen(!open)}
        className="grid size-9 place-items-center rounded-lg bg-brand text-brand-fg shadow-sm hover:bg-brand-hover"
      >
        <Plus aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Quick add"
          className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-2xl"
        >
          {groups.map((g, gi) => (
            <div
              key={g}
              role="group"
              aria-label={g}
              className={clsx(gi > 0 && 'mt-1 border-t border-border-subtle pt-1')}
            >
              <p
                aria-hidden="true"
                className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted"
              >
                {g}
              </p>
              {items
                .filter((it) => it.group === g)
                .map((it) => (
                  <Link
                    key={it.to}
                    role="menuitem"
                    to={it.to}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-body-s text-fg hover:bg-surface-muted"
                  >
                    <Plus aria-hidden="true" className="size-3.5 text-fg-muted" />
                    {it.label}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function UserMenu({ principal, showSettings }: { principal: SessionPrincipal; showSettings: boolean }) {
  const { open, setOpen, ref } = usePopover();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const [signingOut, setSigningOut] = useState(false);
  const row =
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-body-s text-fg hover:bg-surface-muted';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-10 items-center gap-1 rounded-lg px-1 hover:bg-surface-muted"
      >
        <span className="sr-only">Account menu: {principal.displayName}</span>
        <Avatar name={principal.displayName} size="sm" />
        <ChevronDown aria-hidden="true" className="hidden size-3.5 text-fg-muted lg:block" />
      </button>
      {open ? (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-2xl">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <Avatar name={principal.displayName} />
            <div className="min-w-0">
              <p className="truncate text-body-s font-semibold">{principal.displayName}</p>
              <p className="truncate text-caption text-fg-muted">{principal.email}</p>
              <p className="mt-0.5 truncate text-caption text-fg-muted">
                {principal.roles?.join(', ') || principal.role}
              </p>
            </div>
          </div>
          <div className="my-1 h-px bg-border-subtle" />
          {showSettings ? (
            <Link to="/settings" onClick={() => setOpen(false)} className={row}>
              <Settings aria-hidden="true" className="size-4 text-fg-muted" /> Settings
            </Link>
          ) : null}
          {!PROTOTYPE_MODE && principal.actorType === 'staff' ? (
            <Link to="/account/security" onClick={() => setOpen(false)} className={row}>
              <ShieldCheck aria-hidden="true" className="size-4 text-fg-muted" /> Sign-in security
            </Link>
          ) : null}
          <button
            type="button"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut().finally(() => {
                setSigningOut(false);
                void navigate({ to: '/login' });
              });
            }}
            className={row}
          >
            <LogOut aria-hidden="true" className="size-4 text-fg-muted" /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

const typingTarget = (t: EventTarget | null) =>
  t instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);

/** The current page's own list search box, if it has one. */
const pageSearchBox = () =>
  document.querySelector<HTMLInputElement>('#main-content input[type="search"]:not([disabled])');

/** Types into a React-controlled input the way a user would, so the page reacts as usual. */
function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Module-scoped search: on a list page it filters that list (through the page's own search box); anywhere
 * else Enter opens "jump to" with the words typed. "/" focuses it; Ctrl K opens jump-to directly.
 */
function ScopedSearch({ scope, onJump }: { scope?: string; onJump: (q: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const path = useRouterState({ select: (st) => st.location.pathname });
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setValue('');
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || typingTarget(e.target)) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const label = scope ? `Search in ${scope}` : 'Search or jump to';
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-md">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
      />
      <input
        ref={input}
        type="text"
        role="searchbox"
        aria-label={label}
        aria-keyshortcuts="/"
        value={value}
        placeholder={`${label} ( / )`}
        onChange={(e) => {
          setValue(e.target.value);
          const box = pageSearchBox();
          if (box) typeInto(box, e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const box = pageSearchBox();
            if (box) box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            else onJump(value);
          } else if (e.key === 'Escape' && value) {
            e.preventDefault();
            setValue('');
            const box = pageSearchBox();
            if (box) typeInto(box, '');
          }
        }}
        className="h-9 w-full rounded-lg border border-border bg-canvas pl-9 pr-3 text-body-s text-fg outline-none transition-colors placeholder:truncate placeholder:text-fg-muted hover:border-border-strong focus:border-brand focus:bg-surface"
      />
    </div>
  );
}

export function Topbar({
  principal,
  collapsed,
  onToggleSidebar,
  onOpenMenu,
  onOpenPalette,
  quickCreate,
  scope,
  companyName,
  showSettings,
  settingsActive,
}: {
  principal: SessionPrincipal;
  collapsed: boolean;
  onToggleSidebar: () => void;
  onOpenMenu: () => void;
  onOpenPalette: (query?: string) => void;
  quickCreate: QuickCreate[];
  /** Name of the screen the search box searches in (e.g. "Quotations"). */
  scope?: string;
  companyName?: string;
  showSettings: boolean;
  settingsActive: boolean;
}) {
  return (
    <div
      data-app-chrome=""
      className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border-subtle bg-surface/90 px-3 backdrop-blur-md sm:gap-3 lg:px-5"
    >
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation"
        className={clsx(iconBtn, 'shrink-0 lg:hidden')}
      >
        <Menu aria-hidden="true" className="size-5" />
      </button>
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={clsx(iconBtn, 'hidden shrink-0 lg:grid')}
      >
        {collapsed ? (
          <PanelLeftOpen aria-hidden="true" className="size-[18px]" />
        ) : (
          <PanelLeftClose aria-hidden="true" className="size-[18px]" />
        )}
      </button>
      <ScopedSearch scope={scope} onJump={(q) => onOpenPalette(q)} />
      <button
        type="button"
        onClick={() => onOpenPalette()}
        className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-caption text-fg-muted hover:bg-surface-muted hover:text-fg md:flex"
      >
        Jump to
        <kbd className="rounded border border-border bg-surface px-1.5 font-mono text-[11px]">Ctrl K</kbd>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        {companyName ? (
          <span
            title={companyName}
            className="mr-2 hidden max-w-56 truncate text-body-s font-medium text-fg-secondary xl:block"
          >
            {companyName}
          </span>
        ) : null}
        <CreateMenu items={quickCreate} />
        {PROTOTYPE_MODE ? (
          <Notifications principal={principal} />
        ) : (
          <NotificationBell principal={principal} />
        )}
        {showSettings ? (
          <Link
            to="/settings"
            aria-label="Settings"
            title="Settings"
            aria-current={settingsActive ? 'page' : undefined}
            className={clsx(iconBtn, 'hidden sm:grid', settingsActive && 'bg-brand-subtle text-brand')}
          >
            <Settings aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
          </Link>
        ) : null}
        <UserMenu principal={principal} showSettings={showSettings} />
      </div>
    </div>
  );
}
