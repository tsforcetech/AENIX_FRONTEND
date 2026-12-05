import { Database, Home, Tags } from 'lucide-react';
import type { ActorType } from '@/shared/auth/session';
import type { NavGroup } from './navigation';

/**
 * Real-mode (API) route registry — FE-INT-01. A screen appears in a production build only when
 * its vertical slice is wired to the AENIX API. Everything else shows "Not connected yet"
 * instead of sample data. Add an entry here when a slice reaches API WIRED.
 * `permission` = source permission code (UX visibility only; the backend authorises every call).
 */
export interface LiveRoute {
  path: string;
  actors: readonly ActorType[];
  permission?: string;
  /** Requirement IDs covered (traceability). */
  ids: readonly string[];
}

export const LIVE_ROUTES: readonly LiveRoute[] = [
  { path: '/home', actors: ['staff'], ids: ['OP001 (shell)'] },
  { path: '/portal', actors: ['customer'], ids: ['Portal shell'] },
  { path: '/vendor-portal', actors: ['vendor'], ids: ['Portal shell'] },
  {
    path: '/masters/customer-categories',
    actors: ['staff'],
    permission: 'master.reference.view',
    ids: ['M012'],
  },
];

/** Exact path or a child of it (e.g. /masters/customer-categories/abc). */
export function liveRouteFor(pathname: string): LiveRoute | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return [...LIVE_ROUTES]
    .sort((a, b) => b.path.length - a.path.length)
    .find((r) => clean === r.path || clean.startsWith(`${r.path}/`));
}

export const liveStaffNavigation: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', to: '/home', icon: Home, phase: 10 }] },
  {
    label: 'Masters',
    items: [
      {
        label: 'Customer categories',
        to: '/masters/customer-categories',
        icon: Tags,
        phase: 2,
        permission: 'master.reference.view',
      },
    ],
  },
];

export const liveCustomerNavigation: NavGroup[] = [
  { label: 'Customer portal', items: [{ label: 'Dashboard', to: '/portal', icon: Home, phase: 9 }] },
];

export const liveVendorNavigation: NavGroup[] = [
  { label: 'Vendor portal', items: [{ label: 'Dashboard', to: '/vendor-portal', icon: Database, phase: 9 }] },
];
