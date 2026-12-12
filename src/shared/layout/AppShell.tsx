import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  customerPortalNavigation,
  settingsNav,
  staffNavigation,
  vendorPortalNavigation,
} from '@/app/navigation';
import { liveCustomerNavigation, liveStaffNavigation, liveVendorNavigation } from '@/app/live';
import { filterNav, quickCreateActions } from '@/app/live-menu';
import { isSettingsPath, SETTINGS_SECTIONS } from '@/app/settings-catalog';
import type { NavGroup } from '@/app/navigation';
import { LiveGate } from '@/features/live/LiveGate';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { api } from '@/shared/api/http';
import type { SessionPrincipal } from '@/shared/auth/session';
import { PrintHeader } from '@/shared/export/print';
import { hasPermission } from '@/shared/permissions/permissions';
import { CommandPalette, paletteEntries, type PaletteAction } from './CommandPalette';
import { PrototypeBanner } from './PrototypeBanner';
import { activeNavTarget, Sidebar } from './Sidebar';
import { Topbar, type QuickCreate } from './Topbar';

const staffQuickCreate: QuickCreate[] = [
  { label: 'New enquiry', to: '/enquiries/new', group: 'Sales' },
  { label: 'New quotation', to: '/quotations/new', group: 'Sales' },
  { label: 'New sales order', to: '/sales-orders/new', group: 'Sales' },
  { label: 'New customer invoice', to: '/invoices/new', group: 'Sales' },
  { label: 'New receipt', to: '/collections/new', group: 'Sales' },
  { label: 'New job (work order)', to: '/work-orders/new', group: 'Operations' },
  { label: 'New payment', to: '/payments/new', group: 'Purchases' },
];

/** UI preference only (sidebar collapsed or not). Guarded: storage may be unavailable. */
const COLLAPSED_KEY = 'aenix.ui.sidebar-collapsed';
function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}
function writeCollapsed(v: boolean) {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, v ? '1' : '0');
  } catch {
    /* not remembered */
  }
}

/** Company trade/legal name for the top bar; only read when the user may see the company record. */
function useCompanyName(principal: SessionPrincipal): string | undefined {
  const allowed =
    !PROTOTYPE_MODE && principal.actorType === 'staff' && hasPermission(principal, 'master.company.view');
  const company = useQuery({
    queryKey: ['master', 'company'],
    enabled: allowed,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => api.get<Record<string, unknown>>('/api/v1/master/company', { signal }),
  });
  const c = allowed ? company.data : undefined;
  const name = c ? String(c.tradeName || c.legalName || '') : '';
  return name || undefined;
}

export function AppShell({ principal }: { principal: SessionPrincipal }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState<{ open: boolean; query: string }>({ open: false, query: '' });
  const path = useRouterState({ select: (st) => st.location.pathname });
  const staff = principal.actorType === 'staff';

  const groups = visibleGroups(
    PROTOTYPE_MODE
      ? principal.actorType === 'customer'
        ? customerPortalNavigation
        : principal.actorType === 'vendor'
          ? vendorPortalNavigation
          : staffNavigation
      : principal.actorType === 'customer'
        ? liveCustomerNavigation
        : principal.actorType === 'vendor'
          ? liveVendorNavigation
          : liveStaffNavigation,
    principal,
  );
  const quickCreate: QuickCreate[] = !staff
    ? []
    : PROTOTYPE_MODE
      ? staffQuickCreate
      : quickCreateActions(groups).map(({ group, label, to }) => ({ group, label, to }));
  const settingsLinks: PaletteAction[] =
    staff && !PROTOTYPE_MODE
      ? SETTINGS_SECTIONS.flatMap((s) =>
          s.links
            .filter((l) => !l.permission || hasPermission(principal, l.permission))
            .map((l) => ({ label: l.label, to: l.to, group: `Settings · ${s.title}` })),
        )
      : [];
  const paletteActions: PaletteAction[] = [
    ...quickCreate.map((q) => ({ label: q.label, to: q.to, group: 'Create' })),
    ...settingsLinks,
  ];
  const activeTo = activeNavTarget(groups, path);
  const scope =
    groups.flatMap((g) => g.items).find((i) => i.to === activeTo && i.to !== '/home')?.label ??
    (!PROTOTYPE_MODE && staff && path.replace(/\/+$/, '') === '/settings' ? 'Settings' : undefined);
  const companyName = useCompanyName(principal);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette({ open: true, query: '' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const footerItems = PROTOTYPE_MODE && staff ? [settingsNav] : [];
  return (
    <div className="flex min-h-dvh flex-col">
      <PrototypeBanner />
      <div className="flex flex-1">
        <aside
          className={clsx(
            'sticky top-0 hidden h-dvh shrink-0 border-r border-border-subtle bg-surface transition-[width] duration-200 lg:block',
            collapsed ? 'w-[84px]' : 'w-60',
          )}
        >
          <Sidebar groups={groups} footerItems={footerItems} collapsed={collapsed} />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="absolute right-3 top-4 rounded-md p-1.5 text-fg-muted hover:bg-surface-muted"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
              <Sidebar
                groups={groups}
                footerItems={footerItems}
                collapsed={false}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            principal={principal}
            collapsed={collapsed}
            onToggleSidebar={() => {
              writeCollapsed(!collapsed);
              setCollapsed(!collapsed);
            }}
            onOpenMenu={() => setMobileOpen(true)}
            onOpenPalette={(query) => setPalette({ open: true, query: query ?? '' })}
            quickCreate={quickCreate}
            searchEntries={paletteEntries(groups, paletteActions)}
            scope={scope}
            companyName={companyName}
            showSettings={staff}
            settingsActive={!PROTOTYPE_MODE && isSettingsPath(path) && !activeTo}
          />
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 outline-none lg:px-8 lg:py-8"
          >
            <PrintHeader />
            <LiveGate principal={principal} />
          </main>
        </div>
      </div>
      <CommandPalette
        open={palette.open}
        initialQuery={palette.query}
        onClose={() => setPalette({ open: false, query: '' })}
        groups={groups}
        actions={paletteActions}
      />
    </div>
  );
}

/** Real mode: hide items (and their "+" shortcuts) the server-returned permissions don't grant. */
function visibleGroups(groups: NavGroup[], principal: SessionPrincipal): NavGroup[] {
  return PROTOTYPE_MODE ? groups : filterNav(groups, (code) => hasPermission(principal, code));
}
