import {
  Activity,
  BellRing,
  Send,
  BarChart3,
  BookOpenText,
  CalendarClock,
  LayoutDashboard,
  TriangleAlert,
  CreditCard,
  Landmark,
  Network,
  Globe,
  FileCheck2,
  Files,
  FileCog,
  KeyRound,
  Link2,
  Package,
  Scale,
  ShieldCheck,
  ShieldQuestion,
  Tags,
  Users,
  BadgeDollarSign,
  HandCoins,
  ListOrdered,
  SearchCheck,
  Workflow,
  FileUp,
  Columns3,
} from 'lucide-react';
import { ACCOUNTS_D_AREAS, PERM as ACC_D } from '@/features/finance/accounts-d-api';
import { KINDS } from '@/features/finance/docs-api';
import { MASTER_RESOURCES } from '@/features/master-data/registry';
import { DASHBOARDS, dashboardPermission, PERM as RPT } from '@/features/insights/reporting-api';
import {
  CUSTOMER_PORTAL_NAV,
  PORTAL_LIVE_ROUTES,
  VENDOR_PORTAL_NAV,
} from '@/features/portal/live/portal-nav';
import type { ActorType } from '@/shared/auth/session';
import { staffNavigation, type NavGroup, type NavItem } from './navigation';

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
  // Own MFA devices and recovery codes (FE-INT-01-C); any signed-in staff user.
  { path: '/account/security', actors: ['staff'], ids: ['FE-INT-01-C', 'MFA-MULTIDEVICE'] },
  // Customer and vendor portals + internal portal administration (FE-INT-07-E).
  ...PORTAL_LIVE_ROUTES,
  {
    path: '/masters/customer-categories',
    actors: ['staff'],
    permission: 'master.reference.view',
    ids: ['M012'],
  },
  // Operations (FE-INT-03-A): jobs = work orders; detail routes are children of the list path.
  {
    path: '/ops/jobs',
    actors: ['staff'],
    permission: 'operations.job.view',
    ids: ['OP007.01', 'OP007.02', 'OP007.03', 'OP007.04', 'OP007.05', 'OP007.10', 'OP007.12'],
  },
  // Operations (FE-INT-03-B): purchase orders, procurement variances, vendor invoice matching.
  {
    path: '/ops/purchase-orders',
    actors: ['staff'],
    permission: 'operations.procurement.po_view',
    ids: ['OP008.01', 'OP008.02', 'OP008.03', 'OP008.04', 'OP008.05', 'OP008.06', 'OP008.08'],
  },
  {
    path: '/ops/purchase-variances',
    actors: ['staff'],
    permission: 'operations.procurement.po_view',
    ids: ['OP008.06'],
  },
  {
    path: '/ops/vendor-invoice-matching',
    actors: ['staff'],
    permission: 'operations.procurement.invoice_match_prepare',
    ids: ['OP008.07'],
  },
  // Operations (FE-INT-03-C): fleet — trips, allocation, dispatch, POD, expenses, maintenance, documents.
  {
    path: '/ops/fleet',
    actors: ['staff'],
    permission: 'operations.fleet.trip_view',
    ids: [
      'OP009.01',
      'OP009.02',
      'OP009.03',
      'OP009.04',
      'OP009.05',
      'OP009.06',
      'OP009.07',
      'OP009.08',
      'OP009.09',
      'OP009.10',
      'OP009.11',
      'OP009.12',
      'OP009.13',
      'OP009.14',
    ],
  },
  // Operations (FE-INT-03-D): warehouse — inbound, outbound, stock, counts, transfers, capacity and billing.
  {
    path: '/ops/warehouse',
    actors: ['staff'],
    permission: 'operations.warehouse.view',
    ids: [
      'OP010.01',
      'OP010.02',
      'OP010.03',
      'OP010.04',
      'OP010.05',
      'OP010.06',
      'OP010.07',
      'OP010.08',
      'OP010.09',
      'OP010.10',
      'OP010.11',
      'OP010.12',
      'M049',
      'M050',
      'M058',
      'M085',
    ],
  },
  // Operations (FE-INT-03-E): billing workbench — unbilled charges, obligations, preparations, history.
  {
    path: '/ops/billing',
    actors: ['staff'],
    permission: 'operations.billing.view',
    ids: ['OP011.01', 'OP011.02', 'OP011.03', 'OP011.04', 'OP011.05', 'OP011.06', 'OP011.07', 'OP012.01'],
  },
  // Data imports (FE-INT-07-D): shared import centre — history, wizard, batch check/confirm, mapping profiles.
  {
    path: '/imports',
    actors: ['staff'],
    permission: 'operations.imports.view',
    ids: ['FE-INT-07-D', 'M085'],
  },
  { path: '/imports/new', actors: ['staff'], permission: 'operations.imports.stage', ids: ['FE-INT-07-D'] },
  {
    path: '/imports/mappings',
    actors: ['staff'],
    permission: 'master.import_mappings.view',
    ids: ['FE-INT-07-D', 'M085'],
  },
  // Pricing (FE-INT-02-B): rate cards, price lists, rate lookup and override requests (D8, D9).
  { path: '/pricing/selling', actors: ['staff'], permission: 'pricing.selling_rate.view', ids: ['M031'] },
  { path: '/pricing/price-lists', actors: ['staff'], permission: 'pricing.price_list.view', ids: ['M031'] },
  { path: '/pricing/buying', actors: ['staff'], permission: 'pricing.buying_rate.view', ids: ['M032'] },
  { path: '/pricing/lookup', actors: ['staff'], ids: ['FE-INT-02-B'] },
  // Commercial (FE-INT-04-A): enquiries (with stage board and activities), quotations, pipelines.
  {
    path: '/crm/enquiries',
    actors: ['staff'],
    permission: 'commercial.enquiry.view',
    ids: ['OP002.01', 'OP002.02', 'OP002.03', 'OP002.04', 'OP002.05'],
  },
  {
    path: '/crm/quotations',
    actors: ['staff'],
    permission: 'commercial.quotation.view',
    ids: ['OP003.01', 'OP003.02', 'OP003.03', 'OP003.04', 'OP003.05'],
  },
  { path: '/crm/pipelines', actors: ['staff'], permission: 'commercial.config.view', ids: ['M019'] },
  {
    path: '/crm/contracts',
    actors: ['staff'],
    permission: 'commercial.contract.view',
    ids: ['OP004.01', 'OP004.02', 'OP004.03', 'OP004.04', 'OP004.05', 'OP004.06', 'OP004.07', 'OP004.09'],
  },
  {
    path: '/crm/projects',
    actors: ['staff'],
    permission: 'commercial.project.view',
    ids: ['OP005.01', 'OP005.02', 'OP005.03', 'OP005.04', 'OP005.05'],
  },
  {
    path: '/crm/sales-orders',
    actors: ['staff'],
    permission: 'commercial.sales_order.view',
    ids: ['OP006.01', 'OP006.02', 'OP006.03', 'OP006.04', 'OP006.05', 'OP006.06'],
  },
  // Accounts (FE-INT-05-A): finance workbench, years & periods, journal register. Set-up masters are /data/*.
  { path: '/finance', actors: ['staff'], ids: ['FE-INT-05-A'] },
  { path: '/finance/periods', actors: ['staff'], permission: 'finance.invoice.view', ids: ['M007', 'M070'] },
  { path: '/finance/journals', actors: ['staff'], permission: 'finance.journal.view', ids: ['FE-INT-05-A'] },
  // Accounts (FE-INT-05-B): financial reports, receivables, payables, VAT — read only; tabs gate themselves.
  { path: '/finance/reports', actors: ['staff'], ids: ['FE-INT-05-B'] },
  { path: '/finance/receivables', actors: ['staff'], permission: 'finance.ar.view', ids: ['FE-INT-05-B'] },
  { path: '/finance/payables', actors: ['staff'], ids: ['FE-INT-05-B'] },
  { path: '/finance/vat', actors: ['staff'], permission: 'finance.vat.view', ids: ['FE-INT-05-B'] },
  // Accounts (FE-INT-05-C): financial documents up to approval — never posted from here (FIN-001).
  ...(Object.values(KINDS).map((k) => ({
    path: `/finance/docs/${k.kind}`,
    actors: ['staff'] as const,
    permission: k.perm.view,
    ids: ['FE-INT-05-C'],
  })) satisfies LiveRoute[]),
  // Accounts (FE-INT-05-D): contra, opening balances, refunds, vendor bank accounts, bank statements and
  // reconciliation up to approval/close; cheques and advances read only. Nothing is posted (FIN-001).
  ...ACCOUNTS_D_AREAS.map((a) => ({
    path: a.to,
    actors: ['staff'] as const,
    permission: a.permission,
    ids: ['FE-INT-05-D'],
  })),
  // Administration (FE-INT-02-C): users, roles & permissions, privilege approvals, portal links, audit.
  { path: '/admin/users', actors: ['staff'], permission: 'identity.users.view', ids: ['M076'] },
  { path: '/admin/roles', actors: ['staff'], permission: 'identity.roles.view', ids: ['M077'] },
  {
    path: '/admin/privilege-requests',
    actors: ['staff'],
    permission: 'identity.approvals.manage',
    ids: ['M077', 'FE-INT-02-C'],
  },
  { path: '/admin/portal-access', actors: ['staff'], ids: ['M076', 'FE-INT-02-C'] },
  {
    path: '/admin/security-audit',
    actors: ['staff'],
    permission: 'identity.audit.view',
    ids: ['FE-INT-02-C'],
  },
  // Notifications and automation (FE-INT-07-A): own inbox + preferences, notification admin, automation monitor.
  { path: '/notifications', actors: ['staff'], permission: 'notifications.view', ids: ['FE-INT-07-A'] },
  {
    path: '/admin/notification-setup',
    actors: ['staff'],
    permission: 'notifications.templates.view',
    ids: ['M083', 'M084', 'FE-INT-07-A'],
  },
  {
    path: '/admin/notification-deliveries',
    actors: ['staff'],
    permission: 'notifications.deliveries.view',
    ids: ['FE-INT-07-A'],
  },
  {
    path: '/admin/automation',
    actors: ['staff'],
    permission: 'automation.dashboard.view',
    ids: ['FE-INT-07-A'],
  },
  // Documents (FE-INT-07-B): generated output, exports, attachments; settings for types, letterhead, layouts.
  // The library opens with any of history/attachment rights; settings tabs gate themselves.
  { path: '/documents', actors: ['staff'], ids: ['FE-INT-07-B'] },
  { path: '/admin/documents', actors: ['staff'], ids: ['FE-INT-07-B'] },
  // Enterprise setup (FE-INT-02-A): company profile + readiness + master index; sections gate themselves.
  { path: '/setup', actors: ['staff'], ids: ['M001', 'FE-INT-02-A'] },
  ...MASTER_RESOURCES.map((r) => ({
    path: `/data/${r.key}`,
    actors: ['staff'] as const,
    permission: r.view,
    ids: r.ids,
  })),
  // Reports and dashboards (FE-INT-07-C): catalogue, runner, exceptions, KPIs, schedules; dashboards gate per code.
  {
    path: '/reports',
    actors: ['staff'],
    permission: RPT.catalogue,
    ids: ['FE-INT-07-C', 'D1', 'D33', 'D34'],
  },
  {
    path: '/reports/exceptions',
    actors: ['staff'],
    permission: RPT.exceptions,
    ids: ['FE-INT-07-C', 'OP012'],
  },
  { path: '/reports/schedules', actors: ['staff'], permission: RPT.schedulesView, ids: ['FE-INT-07-C'] },
  { path: '/dashboards', actors: ['staff'], ids: ['FE-INT-07-C', 'D4', 'D5'] },
];

/** Exact path or a child of it (e.g. /masters/customer-categories/abc). */
export function liveRouteFor(pathname: string): LiveRoute | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return [...LIVE_ROUTES]
    .sort((a, b) => b.path.length - a.path.length)
    .find((r) => clean === r.path || clean.startsWith(`${r.path}/`));
}

/**
 * Live address for an older or prototype-style address (e.g. /customers → /data/customers), so typed
 * or bookmarked links land on the connected screen instead of "Not connected yet". Exact match only.
 */
export function liveAliasFor(pathname: string): string | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const hit = LIVE_PATH[clean];
  return hit && hit.to !== clean ? hit.to : undefined;
}

/**
 * Prototype path → live (API-wired) path. The live menu keeps the prototype's structure, order
 * and icons; an item without a live path is shown as "Soon" (not clickable) until its slice lands.
 */
const LIVE_PATH: Record<string, { to: string; permission?: string }> = {
  '/home': { to: '/home' },
  '/enquiries': { to: '/crm/enquiries', permission: 'commercial.enquiry.view' },
  '/quotations': { to: '/crm/quotations', permission: 'commercial.quotation.view' },
  '/contracts': { to: '/crm/contracts', permission: 'commercial.contract.view' },
  '/projects': { to: '/crm/projects', permission: 'commercial.project.view' },
  '/sales-orders': { to: '/crm/sales-orders', permission: 'commercial.sales_order.view' },
  '/work-orders': { to: '/ops/jobs', permission: 'operations.job.view' },
  '/purchase-orders': { to: '/ops/purchase-orders', permission: 'operations.procurement.po_view' },
  '/fleet': { to: '/ops/fleet', permission: 'operations.fleet.trip_view' },
  '/warehouse': { to: '/ops/warehouse', permission: 'operations.warehouse.view' },
  '/billing': { to: '/ops/billing', permission: 'operations.billing.view' },
  '/accounts': { to: '/finance', permission: 'finance.invoice.view' },
  '/accounting': { to: '/finance/journals', permission: 'finance.journal.view' },
  '/accounting/period-close': { to: '/finance/periods', permission: 'finance.invoice.view' },
  '/accounts/customer-accounts': { to: '/finance/receivables', permission: 'finance.ar.view' },
  '/accounts/vendor-accounts': { to: '/finance/payables', permission: 'finance.ap_settlement.view' },
  '/accounts/vat': { to: '/finance/vat', permission: 'finance.vat.view' },
  '/accounts/vat-reconciliation': { to: '/finance/reports', permission: 'finance.vat.view' },
  '/invoices': { to: '/finance/docs/sales-invoices', permission: KINDS['sales-invoices'].perm.view },
  '/vendor-bills': {
    to: '/finance/docs/purchase-invoices',
    permission: KINDS['purchase-invoices'].perm.view,
  },
  '/collections': { to: '/finance/docs/receipts', permission: KINDS.receipts.perm.view },
  '/payments': { to: '/finance/docs/vendor-payments', permission: KINDS['vendor-payments'].perm.view },
  '/accounts/journals': {
    to: '/finance/docs/journal-vouchers',
    permission: KINDS['journal-vouchers'].perm.view,
  },
  '/accounts/contra': { to: '/finance/contra-vouchers', permission: ACC_D.contra.view },
  '/accounts/opening-balances': { to: '/finance/opening-balances', permission: ACC_D.opening.view },
  '/accounts/customer-refunds': { to: '/finance/customer-refunds', permission: ACC_D.customerRefund.view },
  '/accounts/vendor-refunds': { to: '/finance/vendor-refunds', permission: ACC_D.vendorRefund.view },
  '/accounts/customer-advances': { to: '/finance/customer-advances', permission: ACC_D.customerAdvance },
  '/accounts/vendor-advances': { to: '/finance/vendor-advances', permission: ACC_D.vendorAdvance },
  '/accounting/bank-reconciliation': { to: '/finance/bank-reconciliation', permission: ACC_D.bankRec.view },
  '/accounts/bank-statements': { to: '/finance/bank-statements', permission: ACC_D.bankRec.view },
  '/collections/pdc': { to: '/finance/received-cheques', permission: ACC_D.receivedCheque },
  '/accounts/pdc-payable': { to: '/finance/issued-cheques', permission: ACC_D.issuedCheque },
  '/masters': { to: '/setup' },
  '/customers': { to: '/data/customers', permission: 'master.customer.view' },
  '/vendors': { to: '/data/vendors', permission: 'master.vendor.view' },
  '/services': { to: '/data/services', permission: 'master.service.view' },
  '/reports': { to: '/reports', permission: RPT.catalogue },
};

/** Extra live-only entries appended to a prototype group. */
const LIVE_EXTRA: Record<string, NavItem[]> = {
  Insights: [
    {
      label: 'Management exceptions',
      to: '/reports/exceptions',
      icon: TriangleAlert,
      phase: 10,
      permission: RPT.exceptions,
    },
    {
      label: 'Scheduled reports',
      to: '/reports/schedules',
      icon: CalendarClock,
      phase: 10,
      permission: RPT.schedulesView,
    },
  ],
  Overview: [
    { label: 'Documents', to: '/documents', icon: Files, phase: 6, permission: 'documents.history.view' },
  ],
  Operations: [
    {
      label: 'Purchase variances',
      to: '/ops/purchase-variances',
      icon: Scale,
      phase: 4,
      permission: 'operations.procurement.po_view',
    },
    {
      label: 'Vendor invoice matching',
      to: '/ops/vendor-invoice-matching',
      icon: FileCheck2,
      phase: 4,
      permission: 'operations.procurement.invoice_match_prepare',
    },
    { label: 'Data imports', to: '/imports', icon: FileUp, phase: 5, permission: 'operations.imports.view' },
  ],
  'Accounting management': [
    {
      label: 'Financial reports',
      to: '/finance/reports',
      icon: BarChart3,
      phase: 8,
      permission: 'finance.statement.view',
    },
    {
      label: 'Chart of accounts',
      to: '/data/chart-of-accounts',
      icon: BookOpenText,
      phase: 8,
      permission: 'finance.invoice.view',
    },
    {
      label: 'Cost centres',
      to: '/data/cost-centres',
      icon: Network,
      phase: 8,
      permission: 'finance.invoice.view',
    },
  ],
  'Banking & cheques': [
    {
      label: 'Bank & cash accounts',
      to: '/data/company-bank-accounts',
      icon: Landmark,
      phase: 8,
      permission: 'finance.funding_account.select',
    },
    {
      label: 'Payment methods',
      to: '/data/payment-methods',
      icon: CreditCard,
      phase: 8,
      permission: 'finance.funding_account.select',
    },
    {
      label: 'Vendor bank accounts',
      to: '/finance/vendor-bank-accounts',
      icon: Landmark,
      phase: 8,
      permission: ACC_D.vendorBank.view,
    },
  ],
  Masters: [
    {
      label: 'Enquiry pipelines',
      to: '/crm/pipelines',
      icon: Workflow,
      phase: 3,
      permission: 'commercial.config.view',
    },
    {
      label: 'Selling rate cards',
      to: '/pricing/selling',
      icon: BadgeDollarSign,
      phase: 2,
      permission: 'pricing.selling_rate.view',
    },
    {
      label: 'Buying rate cards',
      to: '/pricing/buying',
      icon: HandCoins,
      phase: 2,
      permission: 'pricing.buying_rate.view',
    },
    {
      label: 'Price lists',
      to: '/pricing/price-lists',
      icon: ListOrdered,
      phase: 2,
      permission: 'pricing.price_list.view',
    },
    {
      label: 'Rate lookup',
      to: '/pricing/lookup',
      icon: SearchCheck,
      phase: 2,
      permission: 'pricing.price_list.view',
    },
    {
      label: 'Service packages',
      to: '/data/service-packages',
      icon: Package,
      phase: 2,
      permission: 'master.package.view',
    },
    {
      label: 'Customer categories',
      to: '/masters/customer-categories',
      icon: Tags,
      phase: 2,
      permission: 'master.reference.view',
    },
    {
      label: 'Import mapping profiles',
      to: '/imports/mappings',
      icon: Columns3,
      phase: 5,
      permission: 'master.import_mappings.view',
    },
  ],
};

/** Live-only administration group, shown after the prototype groups (each item gated by permission). */
const ADMIN_GROUP: NavGroup = {
  label: 'Administration',
  items: [
    { label: 'Users', to: '/admin/users', icon: Users, phase: 1, permission: 'identity.users.view' },
    {
      label: 'Roles & permissions',
      to: '/admin/roles',
      icon: KeyRound,
      phase: 1,
      permission: 'identity.roles.view',
    },
    {
      label: 'Privilege approvals',
      to: '/admin/privilege-requests',
      icon: ShieldQuestion,
      phase: 1,
      permission: 'identity.approvals.manage',
    },
    {
      label: 'Portal access',
      to: '/admin/portal-access',
      icon: Link2,
      phase: 1,
      permission: 'identity.users.view',
    },
    // FE-INT-07-E: invitations, portal users, shared documents, submissions inbox.
    {
      label: 'Portal administration',
      to: '/admin/portal',
      icon: Globe,
      phase: 9,
      permission: 'portal.admin.view',
    },
    {
      label: 'Document settings',
      to: '/admin/documents',
      icon: FileCog,
      phase: 6,
      permission: 'documents.template.view',
    },
    {
      label: 'Security audit',
      to: '/admin/security-audit',
      icon: ShieldCheck,
      phase: 1,
      permission: 'identity.audit.view',
    },
    // FE-INT-07-A: notification administration and the automation monitor.
    {
      label: 'Notification set-up',
      to: '/admin/notification-setup',
      icon: BellRing,
      phase: 1,
      permission: 'notifications.templates.view',
    },
    {
      label: 'Notification deliveries',
      to: '/admin/notification-deliveries',
      icon: Send,
      phase: 1,
      permission: 'notifications.deliveries.view',
    },
    {
      label: 'Automation monitor',
      to: '/admin/automation',
      icon: Activity,
      phase: 1,
      permission: 'automation.dashboard.view',
    },
  ],
};

/** Live-only dashboards group (FE-INT-07-C); each dashboard needs its own `dashboards.<code>.view`. */
const DASHBOARD_GROUP: NavGroup = {
  label: 'Dashboards',
  items: DASHBOARDS.map((d) => ({
    label: `${d.label} dashboard`,
    to: `/dashboards/${d.code}`,
    icon: LayoutDashboard,
    phase: 10,
    permission: dashboardPermission(d.code),
  })),
};

const prototypeGroups: NavGroup[] = staffNavigation.map((g) => ({
  ...g,
  items: [
    ...g.items.map((it): NavItem => {
      const live = LIVE_PATH[it.to];
      return live
        ? { ...it, to: live.to, permission: live.permission, pending: false }
        : { ...it, pending: true };
    }),
    ...(LIVE_EXTRA[g.label] ?? []),
  ],
}));
/**
 * The live menu shows only screens that work against the server (owner decision 2026-12-08:
 * "only completed points"). Unbuilt items are dropped instead of shown as "Soon", and a group
 * with nothing left disappears. The prototype build still shows the full planned menu.
 */
export const liveStaffNavigation: NavGroup[] = [...prototypeGroups, DASHBOARD_GROUP, ADMIN_GROUP]
  .map((g) => ({ ...g, items: g.items.filter((it) => !it.pending) }))
  .filter((g) => g.items.length > 0);

/** Portal menus (FE-INT-07-E): every item is an API-wired screen (src/features/portal/live/portal-nav.ts). */
export const liveCustomerNavigation: NavGroup[] = CUSTOMER_PORTAL_NAV;

export const liveVendorNavigation: NavGroup[] = VENDOR_PORTAL_NAV;
