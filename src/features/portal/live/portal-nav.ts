import {
  Bell,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FileText,
  Files,
  FolderKanban,
  Home,
  Inbox,
  MessageSquare,
  MessageSquareWarning,
  PackageCheck,
  PackageX,
  Receipt,
  Scale,
  Truck,
  Wallet,
} from 'lucide-react';
import type { NavGroup, NavItem } from '@/app/navigation';
import { PP } from './portal-api';

/**
 * Live portal menus (FE-INT-07-E). Every item is an API-wired screen. `permission` hides the item
 * when the signed-in account lacks it (UX only); each page also re-checks against the ACTIVE
 * membership from /portal/me and the server authorises every call.
 */
const item = (label: string, to: string, icon: NavItem['icon'], permission?: string): NavItem => ({
  label,
  to,
  icon,
  phase: 9,
  permission,
});

export const CUSTOMER_PORTAL_NAV: NavGroup[] = [
  {
    label: 'Customer portal',
    items: [
      item('Dashboard', '/portal', Home, PP.c.dashboard),
      item('Enquiries', '/portal/enquiries', ClipboardList, PP.c.enquiryView),
      item('Quotations', '/portal/quotations', FileText, PP.c.quotationView),
      item('Contracts', '/portal/contracts', FileSignature, PP.c.contract),
      item('Projects', '/portal/projects', FolderKanban, PP.c.project),
      item('Service orders', '/portal/service-orders', ClipboardCheck, PP.c.serviceOrder),
      item('My jobs', '/portal/jobs', Truck, PP.c.job),
      item('My stock', '/portal/stock', Boxes, PP.c.warehouseView),
      item('Stock statement', '/portal/stock-statement', ClipboardList, PP.c.warehouseView),
      item('Damage report', '/portal/damage-report', PackageX, PP.c.warehouseView),
    ],
  },
  {
    label: 'Account',
    items: [
      item('Invoices', '/portal/invoices', Receipt, PP.c.invoice),
      item('Statement and receipts', '/portal/statement', Scale, PP.c.statement),
    ],
  },
  {
    label: 'Help',
    items: [
      item('Documents', '/portal/documents', Files, PP.documentsView),
      item('Messages', '/portal/messages', MessageSquare, PP.messagesView),
      item('Notifications', '/portal/notifications', Bell, PP.notifications),
      item('Report a problem', '/portal/report-problem', MessageSquareWarning, PP.c.exception),
    ],
  },
];

export const VENDOR_PORTAL_NAV: NavGroup[] = [
  {
    label: 'Vendor portal',
    items: [
      item('Dashboard', '/vendor-portal', Home, PP.v.dashboard),
      item('Purchase orders', '/vendor-portal/purchase-orders', FileText, PP.v.poView),
      item('Jobs', '/vendor-portal/jobs', Truck, PP.v.job),
      item('Release orders', '/vendor-portal/release-orders', PackageCheck, PP.v.warehouse),
      item('Goods received notes', '/vendor-portal/grn', Inbox, PP.v.grn),
    ],
  },
  {
    label: 'Account',
    items: [
      item('Submit an invoice', '/vendor-portal/invoices', ClipboardCheck, PP.v.invoice),
      item('Payments', '/vendor-portal/payments', Wallet, PP.v.payment),
      item('Statement', '/vendor-portal/statement', Scale, PP.v.statement),
    ],
  },
  {
    label: 'Help',
    items: [
      item('Documents', '/vendor-portal/documents', Files, PP.documentsView),
      item('Messages', '/vendor-portal/messages', MessageSquare, PP.messagesView),
      item('Notifications', '/vendor-portal/notifications', Bell, PP.notifications),
      item('Report a problem', '/vendor-portal/report-problem', MessageSquareWarning, PP.v.exception),
    ],
  },
];

/** Live route registry entries (actor-gated; pages gate on the active membership's permissions). */
export const PORTAL_LIVE_ROUTES = [
  ...CUSTOMER_PORTAL_NAV.flatMap((g) => g.items).map((i) => ({
    path: i.to,
    actors: ['customer'] as const,
    ids: ['FE-INT-07-E', 'Customer portal'],
  })),
  ...VENDOR_PORTAL_NAV.flatMap((g) => g.items).map((i) => ({
    path: i.to,
    actors: ['vendor'] as const,
    ids: ['FE-INT-07-E', 'Vendor portal'],
  })),
  // Internal administration: tabs gate themselves (portal.admin.* / portal.documents.view).
  { path: '/admin/portal', actors: ['staff'] as const, ids: ['FE-INT-07-E', 'Portal administration'] },
];
