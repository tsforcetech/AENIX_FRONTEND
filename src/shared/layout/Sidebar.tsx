import { Link, useRouterState } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useState } from 'react';
import type { NavGroup, NavItem } from '@/app/navigation';
import { Logo } from '@/shared/ui/Logo';

function NavLink({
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
      <span
        aria-hidden="true"
        className="absolute -left-3 h-5 w-1 rounded-r-full bg-brand opacity-0 transition-opacity group-data-[status=active]:opacity-100"
      />
      <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.8} />
      <span className={clsx('min-w-0 flex-1 truncate', collapsed && 'sr-only')}>{item.label}</span>
    </Link>
  );
}

export function Sidebar({
  groups,
  footerItems = [],
  collapsed,
  onToggle,
  onNavigate,
}: {
  groups: NavGroup[];
  footerItems?: NavItem[];
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className={clsx('flex h-16 shrink-0 items-center gap-2 px-4', collapsed && 'justify-center px-2')}>
        {collapsed ? (
          <span className="grid size-9 place-items-center overflow-hidden rounded-lg">
            <Logo height={22} className="max-w-none -translate-x-[3px] [clip-path:inset(0_62%_0_0)]" />
          </span>
        ) : (
          <Link to="/home" aria-label="AENIX home" className="rounded-md">
            <Logo height={34} />
          </Link>
        )}
      </div>
      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {groups.map((g) =>
          g.collapsible && !collapsed ? (
            <CollapsibleGroup key={g.label} group={g} onNavigate={onNavigate} />
          ) : (
            <div key={g.label}>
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
                    <NavLink item={it} collapsed={collapsed} onNavigate={onNavigate} />
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </nav>
      <div className="space-y-0.5 border-t border-border-subtle px-3 py-3">
        {footerItems.map((it) => (
          <NavLink key={it.to} item={it} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={clsx(
              'flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-body-s font-medium text-fg-muted hover:bg-surface-muted hover:text-fg',
              collapsed && 'justify-center px-0',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-[18px]" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-[18px]" />
            )}
            <span className={clsx(collapsed && 'sr-only')}>Collapse</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** A secondary menu group that opens on demand (open by default when it holds the current page). */
function CollapsibleGroup({ group, onNavigate }: { group: NavGroup; onNavigate?: () => void }) {
  const path = useRouterState({ select: (st) => st.location.pathname });
  const holdsCurrent = group.items.some((it) => path === it.to || path.startsWith(`${it.to}/`));
  const [open, setOpen] = useState(holdsCurrent);
  const id = `nav-${group.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open || holdsCurrent}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mb-1.5 flex w-full items-center justify-between gap-1 rounded-md px-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-muted hover:text-fg"
      >
        <span className="truncate">{group.label}</span>
        <ChevronRight
          aria-hidden="true"
          className={clsx('size-3.5 shrink-0 transition-transform', (open || holdsCurrent) && 'rotate-90')}
        />
      </button>
      <ul id={id} hidden={!(open || holdsCurrent)} className="space-y-0.5">
        {group.items.map((it) => (
          <li key={it.to}>
            <NavLink item={it} collapsed={false} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  );
}
