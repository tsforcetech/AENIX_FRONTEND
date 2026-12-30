import { ACCOUNTS_D_AREAS, PERM as ACC_D } from '@/features/finance/accounts-d-api';
import { KINDS } from '@/features/finance/docs-api';
import { MASTER_RESOURCES, masterGate } from '@/features/master-data/registry';
import { DOC_KINDS, DOC_LISTS } from '@/features/ops-warehouse/doc-lists';
import { PERM as RPT } from '@/features/insights/reporting-api';
import {
  CUSTOMER_PORTAL_NAV,
  PORTAL_LIVE_ROUTES,
  VENDOR_PORTAL_NAV,
} from '@/features/portal/live/portal-nav';
import type { ActorType } from '@/shared/auth/session';
import {
  AUTOMATION_ANY,
  DOCUMENT_SETTINGS_ANY,
  FINANCE_REPORTS_ANY,
  PAYABLES_ANY,
  RATE_LOOKUP_ANY,
} from './gates';
import { LIVE_STAFF_MODULES } from './live-menu';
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
  /** Show the screen when the user holds ANY of these codes (contract `anyOf`). UX only. */
  anyPermission?: readonly string[];
  /**
   * R3-PERM: the contract operations (`METHOD /api/v1/...`) the screen opens with. The gate must equal their
   * x-permission — one operation: its required code or its `anyOf`; several (tabbed screens): any of them.
   * Checked by `live-permissions.test.ts` and `scripts/audit-permissions.mjs`.
   */
  api?: readonly string[];
  /** Requirement IDs covered (traceability). */
  ids: readonly string[];
}

/** List endpoint (under /api/v1/accounts) behind each Accounts-D screen. */
const ACCOUNTS_D_LIST: Record<string, string> = {
  '/finance/contra-vouchers': 'contra-vouchers',
  '/finance/bank-statements': 'bank-reconciliation/statements',
  '/finance/bank-reconciliation': 'bank-reconciliation/sessions',
  '/finance/vendor-bank-accounts': 'vendor-bank-accounts',
  '/finance/received-cheques': 'received-cheques',
  '/finance/issued-cheques': 'issued-cheques',
  '/finance/customer-refunds': 'refunds',
  '/finance/vendor-refunds': 'vendor-refunds',
  '/finance/customer-advances': 'advances',
  '/finance/vendor-advances': 'vendor-advances',
  '/finance/opening-balances': 'opening-balances',
};

export const LIVE_ROUTES: readonly LiveRoute[] = [
  { path: '/home', actors: ['staff'], ids: ['OP001 (shell)', 'UX-002-A'] },
  // Settings hub (UX-002-A): grouped links to every configuration screen; each link gates itself.
  { path: '/settings', actors: ['staff'], ids: ['UX-002-A'] },
  // Own MFA devices and recovery codes (FE-INT-01-C); any signed-in staff user.
  { path: '/account/security', actors: ['staff'], ids: ['FE-INT-01-C', 'MFA-MULTIDEVICE'] },
  // In-app help guide (HELP-001): static text, no API calls; any signed-in staff user.
  { path: '/help', actors: ['staff'], ids: ['HELP-001'] },
  // Customer and vendor portals + internal portal administration (FE-INT-07-E).
  ...PORTAL_LIVE_ROUTES,
  {
    path: '/masters/customer-categories',
    actors: ['staff'],
    permission: 'master.reference.view',
    api: ['GET /api/v1/master/customer-categories'],
    ids: ['M012'],
  },
  // Operations (FE-INT-03-A): jobs = work orders; detail routes are children of the list path.
  {
    path: '/ops/jobs',
    actors: ['staff'],
    permission: 'operations.job.view',
    api: ['GET /api/v1/operations/jobs'],
    ids: ['OP007.01', 'OP007.02', 'OP007.03', 'OP007.04', 'OP007.05', 'OP007.10', 'OP007.12'],
  },
  // Operations (FE-INT-03-B): purchase orders, procurement variances, vendor invoice matching.
  {
    path: '/ops/purchase-orders',
    actors: ['staff'],
    permission: 'operations.procurement.po_view',
    api: ['GET /api/v1/operations/purchase-orders'],
    ids: ['OP008.01', 'OP008.02', 'OP008.03', 'OP008.04', 'OP008.05', 'OP008.06', 'OP008.08'],
  },
  {
    path: '/ops/purchase-variances',
    actors: ['staff'],
    permission: 'operations.procurement.po_view',
    api: ['GET /api/v1/operations/purchase-orders/variances'],
    ids: ['OP008.06'],
  },
  {
    path: '/ops/vendor-invoice-matching',
    actors: ['staff'],
    permission: 'operations.procurement.invoice_match_prepare',
    api: ['GET /api/v1/operations/purchase-orders/invoice-matching'],
    ids: ['OP008.07'],
  },
  // Operations (FE-INT-03-C): fleet — trips, allocation, dispatch, POD, expenses, maintenance, documents.
  {
    path: '/ops/fleet',
    actors: ['staff'],
    permission: 'operations.fleet.trip_view',
    api: ['GET /api/v1/operations/fleet/trips'],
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
    api: ['GET /api/v1/operations/warehouse/inbound-register'],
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
  // Warehouse items (pack levels) and stock on hand by item / batch (WH-ITEM-SOH).
  {
    path: '/ops/warehouse/items',
    actors: ['staff'],
    permission: 'operations.warehouse.view',
    api: ['GET /api/v1/operations/warehouse/masters/products'],
    ids: ['M085'],
  },
  {
    path: '/ops/warehouse/stock',
    actors: ['staff'],
    permission: 'operations.warehouse.stock_inquiry',
    api: ['GET /api/v1/operations/warehouse/stock/balances'],
    ids: ['OP010.07'],
  },
  // DELTA-1221 warehouse stock: lots & expiry (BE-173/175), pallets (BE-174), ageing (BE-184), shelf-life rules (BE-175).
  ...[
    '/ops/warehouse/lots',
    '/ops/warehouse/pallets',
    '/ops/warehouse/ageing',
    '/ops/warehouse/shelf-life',
  ].map((path) => ({
    path,
    actors: ['staff' as const],
    permission: 'operations.warehouse.stock_inquiry',
    api: [
      {
        '/ops/warehouse/lots': 'GET /api/v1/operations/warehouse/stock/lots',
        '/ops/warehouse/pallets': 'GET /api/v1/operations/warehouse/pallets',
        '/ops/warehouse/ageing': 'GET /api/v1/operations/warehouse/stock/ageing',
        '/ops/warehouse/shelf-life': 'GET /api/v1/operations/warehouse/masters/shelf-life-settings',
      }[path]!,
    ],
    ids: ['OP010.07'],
  })),
  // R3-PERM: warehouse screens whose list needs a code other than operations.warehouse.view (they used to fall
  // under /ops/warehouse and showed "Access denied" to a user the menu offered them to).
  ...DOC_KINDS.map((kind) => ({
    path: `/ops/warehouse/documents/${kind}`,
    actors: ['staff' as const],
    permission: `operations.warehouse.${DOC_LISTS[kind].permission}`,
    api: [`GET /api/v1/operations/warehouse/${kind}`],
    ids: ['BE-045'],
  })),
  {
    path: '/ops/warehouse/reconciliations',
    actors: ['staff'],
    permission: 'operations.warehouse.stock_inquiry',
    api: ['GET /api/v1/operations/warehouse/stock-reconciliations'],
    ids: ['BE-182'],
  },
  {
    path: '/ops/warehouse/period-statement',
    actors: ['staff'],
    permission: 'operations.warehouse.stock_inquiry',
    api: ['GET /api/v1/operations/warehouse/stock/period-statement'],
    ids: ['BE-183'],
  },
  {
    path: '/ops/warehouse/damage-report',
    actors: ['staff'],
    permission: 'operations.warehouse.inbound_view',
    api: ['GET /api/v1/operations/warehouse/reports/monthly-damage'],
    ids: ['BE-179'],
  },
  {
    path: '/ops/warehouse/storage-multi-site',
    actors: ['staff'],
    permission: 'operations.warehouse.storage_calculate',
    api: ['POST /api/v1/operations/warehouse/storage-billing/calculate-multi-site'],
    ids: ['BE-185'],
  },
  // Operations (FE-INT-03-E): billing workbench — unbilled charges, obligations, preparations, history.
  {
    path: '/ops/billing',
    actors: ['staff'],
    permission: 'operations.billing.view',
    api: ['GET /api/v1/operations/billing/obligations'],
    ids: ['OP011.01', 'OP011.02', 'OP011.03', 'OP011.04', 'OP011.05', 'OP011.06', 'OP011.07', 'OP012.01'],
  },
  // DELTA-1221 BE-039: central exceptions register (assign needs operations.warehouse.discrepancy_resolve).
  {
    path: '/ops/exceptions',
    actors: ['staff'],
    permission: 'operations.warehouse.outbound_view',
    api: ['GET /api/v1/operations/exceptions'],
    ids: ['BE-039'],
  },
  // Data imports (FE-INT-07-D): shared import centre — history, wizard, batch check/confirm, mapping profiles.
  {
    path: '/imports',
    actors: ['staff'],
    permission: 'operations.imports.view',
    api: ['GET /api/v1/imports/batches'],
    ids: ['FE-INT-07-D', 'M085'],
  },
  {
    path: '/imports/new',
    actors: ['staff'],
    permission: 'operations.imports.stage',
    api: ['POST /api/v1/imports/batches'],
    ids: ['FE-INT-07-D'],
  },
  {
    path: '/imports/mappings',
    actors: ['staff'],
    permission: 'master.import_mappings.view',
    api: ['GET /api/v1/imports/mappings'],
    ids: ['FE-INT-07-D', 'M085'],
  },
  // Pricing (FE-INT-02-B): rate cards, price lists, rate lookup and override requests (D8, D9).
  {
    path: '/pricing/selling',
    actors: ['staff'],
    permission: 'pricing.selling_rate.view',
    api: ['GET /api/v1/pricing/selling-rate-cards'],
    ids: ['M031'],
  },
  {
    path: '/pricing/price-lists',
    actors: ['staff'],
    permission: 'pricing.price_list.view',
    api: ['GET /api/v1/pricing/price-lists'],
    ids: ['M031'],
  },
  {
    path: '/pricing/buying',
    actors: ['staff'],
    permission: 'pricing.buying_rate.view',
    api: ['GET /api/v1/pricing/buying-rate-cards'],
    ids: ['M032'],
  },
  // Rate lookup: open to a user who may look up either buying or selling rates (contract anyOf, handoff C1).
  {
    path: '/pricing/lookup',
    actors: ['staff'],
    anyPermission: RATE_LOOKUP_ANY,
    api: ['POST /api/v1/pricing/rate-lookup'],
    ids: ['FE-INT-02-B'],
  },
  // BE-153: price override requests and approvals (pricing.override or pricing.selling_rate.view to read).
  {
    path: '/pricing/overrides',
    actors: ['staff'],
    anyPermission: ['pricing.override', 'pricing.selling_rate.view'],
    api: ['GET /api/v1/pricing/overrides'],
    ids: ['BE-153'],
  },
  // Commercial (FE-INT-04-A): enquiries (with stage board and activities), quotations, pipelines.
  {
    path: '/crm/enquiries',
    actors: ['staff'],
    permission: 'commercial.enquiry.view',
    api: ['GET /api/v1/commercial/enquiries'],
    ids: ['OP002.01', 'OP002.02', 'OP002.03', 'OP002.04', 'OP002.05'],
  },
  {
    path: '/crm/quotations',
    actors: ['staff'],
    permission: 'commercial.quotation.view',
    api: ['GET /api/v1/commercial/quotations'],
    ids: ['OP003.01', 'OP003.02', 'OP003.03', 'OP003.04', 'OP003.05'],
  },
  {
    path: '/crm/quotations/quick',
    actors: ['staff'],
    permission: 'commercial.quotation.manage',
    api: ['POST /api/v1/commercial/quotations'],
    ids: ['OP003.01'],
  },
  // DOC-EDIT-1: one-screen edit (a `$id` segment matches any one id).
  {
    path: '/crm/quotations/$id/edit',
    actors: ['staff'],
    permission: 'commercial.quotation.manage',
    api: ['PUT /api/v1/commercial/quotations/{id}'],
    ids: ['OP003.01', 'DOC-EDIT-1'],
  },
  {
    path: '/crm/pipelines',
    actors: ['staff'],
    permission: 'commercial.config.view',
    api: ['GET /api/v1/commercial/enquiry-pipelines'],
    ids: ['M019'],
  },
  {
    path: '/crm/quotation-templates',
    actors: ['staff'],
    permission: 'commercial.config.view',
    api: ['GET /api/v1/commercial/quotation-templates'],
    ids: ['BE-142'],
  },
  {
    path: '/crm/contracts',
    actors: ['staff'],
    permission: 'commercial.contract.view',
    api: ['GET /api/v1/commercial/contracts'],
    ids: ['OP004.01', 'OP004.02', 'OP004.03', 'OP004.04', 'OP004.05', 'OP004.06', 'OP004.07', 'OP004.09'],
  },
  {
    path: '/crm/projects',
    actors: ['staff'],
    permission: 'commercial.project.view',
    api: ['GET /api/v1/commercial/projects'],
    ids: ['OP005.01', 'OP005.02', 'OP005.03', 'OP005.04', 'OP005.05'],
  },
  {
    path: '/crm/sales-orders',
    actors: ['staff'],
    permission: 'commercial.sales_order.view',
    api: ['GET /api/v1/commercial/sales-orders'],
    ids: ['OP006.01', 'OP006.02', 'OP006.03', 'OP006.04', 'OP006.05', 'OP006.06'],
  },
  {
    path: '/crm/sales-orders/$id/edit',
    actors: ['staff'],
    permission: 'commercial.sales_order.manage',
    api: ['PUT /api/v1/commercial/sales-orders/{id}'],
    ids: ['OP006.02', 'DOC-EDIT-1'],
  },
  // Accounts (FE-INT-05-A): finance workbench, years & periods, journal register. Set-up masters are /data/*.
  { path: '/finance', actors: ['staff'], ids: ['FE-INT-05-A'] },
  {
    path: '/finance/periods',
    actors: ['staff'],
    permission: 'finance.invoice.view',
    api: ['GET /api/v1/accounts/financial-years'],
    ids: ['M007', 'M070'],
  },
  {
    path: '/finance/journals',
    actors: ['staff'],
    permission: 'finance.journal.view',
    api: ['GET /api/v1/accounts/journals/register'],
    ids: ['FE-INT-05-A'],
  },
  // Accounts (FE-INT-05-B): financial reports, receivables, payables, VAT — read only; tabs gate themselves.
  {
    path: '/finance/reports',
    actors: ['staff'],
    anyPermission: FINANCE_REPORTS_ANY,
    api: [
      'GET /api/v1/accounts/reports/trial-balance/summary',
      'GET /api/v1/accounts/reports/general-ledger/{glAccountId}/statement',
      'GET /api/v1/accounts/reports/trial-balance',
      'GET /api/v1/accounts/reports/customer-collections',
      'GET /api/v1/accounts/reports/advance-balances',
      'GET /api/v1/accounts/revenue-recognition/unbilled',
      'GET /api/v1/accounts/reports/vat-reconciliation',
      'GET /api/v1/accounts/reports/ap-settlement-reconciliation',
    ],
    ids: ['FE-INT-05-B'],
  },
  {
    path: '/finance/receivables',
    actors: ['staff'],
    permission: 'finance.ar.view',
    api: ['GET /api/v1/accounts/ar/open-items'],
    ids: ['FE-INT-05-B'],
  },
  {
    path: '/finance/credit-policies',
    actors: ['staff'],
    permission: 'finance.ar.view',
    api: ['GET /api/v1/accounts/ar/credit-policies'],
    ids: ['FE-INT-08'],
  },
  {
    path: '/finance/payables',
    actors: ['staff'],
    anyPermission: PAYABLES_ANY,
    api: ['GET /api/v1/accounts/reports/ap-aging', 'GET /api/v1/accounts/reports/completed-uninvoiced'],
    ids: ['FE-INT-05-B'],
  },
  {
    path: '/finance/vat',
    actors: ['staff'],
    permission: 'finance.vat.view',
    api: ['GET /api/v1/accounts/vat/register'],
    ids: ['FE-INT-05-B'],
  },
  // GAP-B / C3: pro-forma register and detail (finance.sales_invoice.view; created from the register or Sales invoices).
  {
    path: '/finance/pro-forma',
    actors: ['staff'],
    permission: 'finance.sales_invoice.view',
    api: ['GET /api/v1/accounts/pro-forma'],
    ids: ['GAP-B', 'C3'],
  },
  // Accounts (FE-INT-05-C): financial documents up to approval — never posted from here (FIN-001).
  ...(Object.values(KINDS).map((k) => ({
    path: `/finance/docs/${k.kind}`,
    actors: ['staff'] as const,
    permission: k.perm.view,
    api: [`GET ${k.path}`],
    ids: ['FE-INT-05-C'],
  })) satisfies LiveRoute[]),
  // Accounts (FE-INT-05-D): contra, opening balances, refunds, vendor bank accounts, bank statements and
  // reconciliation up to approval/close; cheques and advances read only. Nothing is posted (FIN-001).
  ...ACCOUNTS_D_AREAS.map((a) => ({
    path: a.to,
    actors: ['staff'] as const,
    permission: a.permission,
    api: [`GET /api/v1/accounts/${ACCOUNTS_D_LIST[a.to]}`],
    ids: ['FE-INT-05-D'],
  })),
  // Administration (FE-INT-02-C): users, roles & permissions, privilege approvals, portal links, audit.
  {
    path: '/admin/users',
    actors: ['staff'],
    permission: 'identity.users.view',
    api: ['GET /api/v1/identity/users'],
    ids: ['M076'],
  },
  {
    path: '/admin/roles',
    actors: ['staff'],
    permission: 'identity.roles.view',
    api: ['GET /api/v1/identity/roles'],
    ids: ['M077'],
  },
  {
    path: '/admin/privilege-requests',
    actors: ['staff'],
    permission: 'identity.approvals.manage',
    api: ['GET /api/v1/identity/privilege-requests'],
    ids: ['M077', 'FE-INT-02-C'],
  },
  {
    path: '/admin/portal-access',
    actors: ['staff'],
    anyPermission: ['identity.parties.bind', 'identity.users.view'],
    api: ['GET /api/v1/identity/party-bindings'],
    ids: ['M076', 'FE-INT-02-C'],
  },
  {
    path: '/admin/security-audit',
    actors: ['staff'],
    permission: 'identity.audit.view',
    api: ['GET /api/v1/identity/audit'],
    ids: ['FE-INT-02-C'],
  },
  // Notifications and automation (FE-INT-07-A): own inbox + preferences, notification admin, automation monitor.
  {
    path: '/notifications',
    actors: ['staff'],
    permission: 'notifications.view',
    api: ['GET /api/v1/notifications'],
    ids: ['FE-INT-07-A'],
  },
  {
    path: '/admin/notification-setup',
    actors: ['staff'],
    permission: 'notifications.templates.view',
    api: ['GET /api/v1/notifications/templates', 'GET /api/v1/notifications/rules'],
    ids: ['M083', 'M084', 'FE-INT-07-A'],
  },
  {
    path: '/admin/notification-deliveries',
    actors: ['staff'],
    permission: 'notifications.deliveries.view',
    api: ['GET /api/v1/notifications/deliveries'],
    ids: ['FE-INT-07-A'],
  },
  {
    path: '/admin/automation',
    actors: ['staff'],
    anyPermission: AUTOMATION_ANY,
    api: [
      'GET /api/v1/automation/workers',
      'GET /api/v1/automation/health',
      'GET /api/v1/automation/jobs',
      'GET /api/v1/automation/schedules',
      'GET /api/v1/automation/executions',
      'GET /api/v1/automation/dead-letters',
    ],
    ids: ['FE-INT-07-A'],
  },
  // Documents (FE-INT-07-B): generated output, exports, attachments; settings for types, letterhead, layouts.
  // The library opens with any of history/attachment rights; settings tabs gate themselves.
  { path: '/documents', actors: ['staff'], ids: ['FE-INT-07-B'] },
  {
    path: '/admin/documents',
    actors: ['staff'],
    anyPermission: DOCUMENT_SETTINGS_ANY,
    api: ['GET /api/v1/documents/templates', 'GET /api/v1/documents/types', 'GET /api/v1/documents/branding'],
    ids: ['FE-INT-07-B'],
  },
  // Enterprise setup (FE-INT-02-A): company profile + readiness + master index; sections gate themselves.
  { path: '/setup', actors: ['staff'], ids: ['M001', 'FE-INT-02-A'] },
  // All masters (owner feedback 2026-12-16): one page linking every master; each link gates itself.
  { path: '/data', actors: ['staff'], ids: ['FE-INT-02-A'] },
  ...MASTER_RESOURCES.map((r) => ({
    path: `/data/${r.key}`,
    actors: ['staff'] as const,
    ...masterGate(r),
    api: [`GET ${r.path.split('?')[0]}`],
    ids: r.ids,
  })),
  // Reports and dashboards (FE-INT-07-C): catalogue, runner, exceptions, KPIs, schedules; dashboards gate per code.
  {
    path: '/reports',
    actors: ['staff'],
    permission: RPT.catalogue,
    api: ['GET /api/v1/reports/catalogue'],
    ids: ['FE-INT-07-C', 'D1', 'D33', 'D34'],
  },
  {
    path: '/reports/exceptions',
    actors: ['staff'],
    permission: RPT.exceptions,
    api: ['GET /api/v1/reports/exceptions'],
    ids: ['FE-INT-07-C', 'OP012'],
  },
  {
    path: '/reports/schedules',
    actors: ['staff'],
    permission: RPT.schedulesView,
    api: ['GET /api/v1/reports/schedules'],
    ids: ['FE-INT-07-C'],
  },
  { path: '/dashboards', actors: ['staff'], ids: ['FE-INT-07-C', 'D4', 'D5'] },
];

/** A registered path matches itself or a child of it; a `$id` segment matches any one segment. */
const matchesRoute = (clean: string, path: string) => {
  if (!path.includes('$')) return clean === path || clean.startsWith(`${path}/`);
  const want = path.split('/');
  const got = clean.split('/');
  return got.length >= want.length && want.every((w, i) => (w.startsWith('$') ? !!got[i] : w === got[i]));
};

/** Exact path or a child of it (e.g. /masters/customer-categories/abc). */
export function liveRouteFor(pathname: string): LiveRoute | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return [...LIVE_ROUTES]
    .sort((a, b) => b.path.length - a.path.length)
    .find((r) => matchesRoute(clean, r.path));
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
 * Prototype path → live (API-wired) path, used only to redirect older or prototype-style addresses.
 * The live menu itself is defined in `live-menu.ts`.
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
  '/masters': { to: '/data' },
  '/customers': { to: '/data/customers', permission: 'master.customer.view' },
  '/vendors': { to: '/data/vendors', permission: 'master.vendor.view' },
  '/services': { to: '/data/services', permission: 'master.service.view' },
  '/reports': { to: '/reports', permission: RPT.catalogue },
};

/**
 * The live menu shows only screens that work against the server (owner decision 2026-12-08:
 * "only completed points"), arranged in modules (UX-002-A, src/app/live-menu.ts). Configuration screens
 * are reached from Settings (src/app/settings-catalog.ts). The prototype build keeps its planned menu.
 */
export const liveStaffNavigation: NavGroup[] = LIVE_STAFF_MODULES;

/** Portal menus (FE-INT-07-E): every item is an API-wired screen (src/features/portal/live/portal-nav.ts). */
export const liveCustomerNavigation: NavGroup[] = CUSTOMER_PORTAL_NAV;

export const liveVendorNavigation: NavGroup[] = VENDOR_PORTAL_NAV;
