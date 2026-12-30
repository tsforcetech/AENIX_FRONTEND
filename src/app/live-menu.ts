import {
  BarChart3,
  Calculator,
  Database,
  Files,
  Home,
  Landmark,
  ShoppingBag,
  Tags,
  Truck,
  BadgeDollarSign,
  type LucideIcon,
} from 'lucide-react';
import { ALL_MASTER_LINKS } from '@/features/master-data/AllMastersPage';
import { masterViewCodes } from '@/features/master-data/registry';
import { PERM as ACC_D } from '@/features/finance/accounts-d-api';
import { KINDS } from '@/features/finance/docs-api';
import { PERM as RPT } from '@/features/insights/reporting-api';
import { FINANCE_REPORTS_ANY, PAYABLES_ANY, RATE_LOOKUP_ANY } from './gates';
import { gateAllows } from '@/shared/permissions/permissions';
import type { NavGroup, NavItem } from './navigation';

/**
 * Live staff menu (UX-002-A). Modules follow the industry-standard accounting layout: Home, Items & pricing,
 * Sales, Operations, Purchases, Banking, Accountant, Masters, Reports, Documents. Only connected (live) screens are
 * listed; configuration lives in Settings (src/app/settings-catalog.ts). URLs are unchanged — this file
 * only decides where a screen appears and what it is called. Permission codes are UX only.
 */
const item = (label: string, to: string, permission?: string, create?: NavItem['create']): NavItem => ({
  label,
  to,
  permission,
  create,
  icon: MODULE_ICON_FALLBACK,
  phase: 10,
});

/** Children are text-only in the menu; the icon field is required by NavItem but not drawn for them. */
const MODULE_ICON_FALLBACK: LucideIcon = Files;

const mod = (label: string, icon: LucideIcon, items: NavItem[]): NavGroup => ({ label, icon, items });
const single = (label: string, icon: LucideIcon, to: string, permission?: string): NavGroup => ({
  label,
  icon,
  to,
  items: [{ label, to, icon, permission, phase: 10 }],
});

export const LIVE_STAFF_MODULES: NavGroup[] = [
  single('Home', Home, '/home'),
  mod('Items & pricing', Tags, [
    item('Services', '/data/services', 'master.service.view'),
    item('Service packages', '/data/service-packages', 'master.package.view'),
    item('Price lists', '/pricing/price-lists', 'pricing.price_list.view'),
    item('Selling rate cards', '/pricing/selling', 'pricing.selling_rate.view'),
    item('Buying rate cards', '/pricing/buying', 'pricing.buying_rate.view'),
    { ...item('Rate lookup', '/pricing/lookup'), anyPermission: RATE_LOOKUP_ANY },
    {
      ...item('Price overrides', '/pricing/overrides'),
      anyPermission: ['pricing.override', 'pricing.selling_rate.view'],
    },
  ]),
  mod('Sales', BadgeDollarSign, [
    item('Customers', '/data/customers', 'master.customer.view'),
    item('Enquiries', '/crm/enquiries', 'commercial.enquiry.view', {
      label: 'New enquiry',
      to: '/crm/enquiries/new',
      permission: 'commercial.enquiry.manage',
    }),
    item('Quotations', '/crm/quotations', 'commercial.quotation.view', {
      label: 'New quotation',
      to: '/crm/quotations/new',
      permission: 'commercial.quotation.manage',
    }),
    item('Contracts', '/crm/contracts', 'commercial.contract.view'),
    item('Projects', '/crm/projects', 'commercial.project.view'),
    item('Sales orders', '/crm/sales-orders', 'commercial.sales_order.view', {
      label: 'New sales order',
      to: '/crm/sales-orders/new',
      permission: 'commercial.sales_order.manage',
    }),
    item('Invoices', '/finance/docs/sales-invoices', KINDS['sales-invoices'].perm.view),
    item('Pro-forma invoices', '/finance/pro-forma', 'finance.sales_invoice.view'),
    item('Payments received', '/finance/docs/receipts', KINDS.receipts.perm.view),
    item('Customer advances', '/finance/customer-advances', ACC_D.customerAdvance),
    item('Customer refunds', '/finance/customer-refunds', ACC_D.customerRefund.view),
    item('Receivables', '/finance/receivables', 'finance.ar.view'),
    item('Credit policies', '/finance/credit-policies', 'finance.ar.view'),
  ]),
  mod('Operations', Truck, [
    item('Jobs', '/ops/jobs', 'operations.job.view'),
    item('Fleet & trips', '/ops/fleet', 'operations.fleet.trip_view'),
    item('Warehouse', '/ops/warehouse', 'operations.warehouse.view'),
    item('Stock on hand', '/ops/warehouse/stock', 'operations.warehouse.stock_inquiry'),
    item('Lots & expiry', '/ops/warehouse/lots', 'operations.warehouse.stock_inquiry'),
    item('Pallets', '/ops/warehouse/pallets', 'operations.warehouse.stock_inquiry'),
    item('Stock ageing', '/ops/warehouse/ageing', 'operations.warehouse.stock_inquiry'),
    item('Items', '/ops/warehouse/items', 'operations.warehouse.view'),
    // DELTA-1221 warehouse operations (BE-045, BE-182, BE-183, BE-179, BE-185).
    item('Warehouse documents', '/ops/warehouse/documents/grns', 'operations.warehouse.grn_view'),
    item('Stock reconciliation', '/ops/warehouse/reconciliations', 'operations.warehouse.stock_inquiry'),
    item('Stock statement', '/ops/warehouse/period-statement', 'operations.warehouse.stock_inquiry'),
    item('Damage report', '/ops/warehouse/damage-report', 'operations.warehouse.inbound_view'),
    item(
      'Multi-site storage billing',
      '/ops/warehouse/storage-multi-site',
      'operations.warehouse.storage_calculate',
    ),
    item('Billing workbench', '/ops/billing', 'operations.billing.view'),
    item('Exceptions', '/ops/exceptions', 'operations.warehouse.outbound_view'),
  ]),
  mod('Purchases', ShoppingBag, [
    item('Vendors', '/data/vendors', 'master.vendor.view'),
    item('Purchase orders', '/ops/purchase-orders', 'operations.procurement.po_view'),
    item('Bills', '/finance/docs/purchase-invoices', KINDS['purchase-invoices'].perm.view),
    item(
      'Vendor invoice matching',
      '/ops/vendor-invoice-matching',
      'operations.procurement.invoice_match_prepare',
    ),
    item('Purchase variances', '/ops/purchase-variances', 'operations.procurement.po_view'),
    item('Payments made', '/finance/docs/vendor-payments', KINDS['vendor-payments'].perm.view),
    item('Vendor advances', '/finance/vendor-advances', ACC_D.vendorAdvance),
    item('Vendor refunds', '/finance/vendor-refunds', ACC_D.vendorRefund.view),
    { ...item('Payables', '/finance/payables'), anyPermission: PAYABLES_ANY },
  ]),
  mod('Banking', Landmark, [
    item('Bank & cash accounts', '/data/company-bank-accounts', 'finance.funding_account.select'),
    item('Remittance accounts', '/finance/remittance-accounts', 'finance.funding_account.manage'),
    item('Bank statements', '/finance/bank-statements', ACC_D.bankRec.view),
    item('Bank reconciliation', '/finance/bank-reconciliation', ACC_D.bankRec.view),
    item('Cheques received', '/finance/received-cheques', ACC_D.receivedCheque),
    item('Cheques issued', '/finance/issued-cheques', ACC_D.issuedCheque),
    item('Contra', '/finance/contra-vouchers', ACC_D.contra.view),
    item('Vendor bank accounts', '/finance/vendor-bank-accounts', ACC_D.vendorBank.view),
  ]),
  mod('Accountant', Calculator, [
    item('Finance workbench', '/finance', 'finance.invoice.view'),
    item('Journals', '/finance/docs/journal-vouchers', KINDS['journal-vouchers'].perm.view),
    item('Journal register', '/finance/journals', 'finance.journal.view'),
    item('Chart of accounts', '/data/chart-of-accounts', 'finance.invoice.view'),
    item('Cost centres', '/data/cost-centres', 'finance.invoice.view'),
    item('Opening balances', '/finance/opening-balances', ACC_D.opening.view),
    item('VAT', '/finance/vat', 'finance.vat.view'),
    item('Periods & closing', '/finance/periods', 'finance.invoice.view'),
    item('Exchange rates', '/data/fx-rates', 'finance.journal.view'),
    { ...item('Financial reports', '/finance/reports'), anyPermission: FINANCE_REPORTS_ANY },
  ]),
  {
    label: 'Masters',
    icon: Database,
    to: '/data',
    items: [
      {
        label: 'Masters',
        to: '/data',
        icon: Database,
        anyPermission: [...new Set(ALL_MASTER_LINKS.flatMap((l) => masterViewCodes(l)))],
        phase: 10,
      },
    ],
  },
  single('Reports', BarChart3, '/reports', RPT.catalogue),
  single('Documents', Files, '/documents', 'documents.history.view'),
];

/** Every quick-create action, in the groups of the top bar "+" menu. */
export const QUICK_CREATE_GROUPS = ['Sales', 'Purchases', 'Operations', 'Accountant'] as const;

export function quickCreateActions(
  modules: NavGroup[],
): { group: string; label: string; to: string; permission?: string }[] {
  return modules.flatMap((m) =>
    (QUICK_CREATE_GROUPS as readonly string[]).includes(m.label)
      ? m.items.flatMap((i) => (i.create ? [{ group: m.label, ...i.create }] : []))
      : [],
  );
}

/**
 * Menu as one user sees it: items (and their "+" shortcuts) the user's permissions do not grant are dropped,
 * and so is a module left empty. UX only — the server authorises every call.
 */
export function filterNav(groups: NavGroup[], can: (code: string) => boolean): NavGroup[] {
  const ok = (code?: string) => !code || can(code);
  return groups
    .map((g) => ({
      ...g,
      items: g.items
        .filter((i) => gateAllows(i, can))
        .map((i) => (i.create && !ok(i.create.permission) ? { ...i, create: undefined } : i)),
    }))
    .filter((g) => g.items.length > 0);
}
