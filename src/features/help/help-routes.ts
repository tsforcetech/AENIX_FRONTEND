import { HELP_MASTERS, HELP_MODULES, type HelpScreen } from './help-content';

/** URL prefix → help screen name. The longest matching prefix wins. */
const ROUTES: [string, string][] = [
  ['/home', 'Home'],
  ['/data/services', 'Services'],
  ['/data/service-packages', 'Service packages'],
  ['/pricing/price-lists', 'Price lists'],
  ['/pricing/selling', 'Selling rate cards'],
  ['/pricing/buying', 'Buying rate cards'],
  ['/pricing/lookup', 'Rate lookup'],
  ['/pricing/overrides', 'Price overrides'],
  ['/data/customers', 'Customers'],
  ['/crm/enquiries', 'Enquiries'],
  ['/crm/quotations', 'Quotations'],
  ['/crm/contracts', 'Contracts'],
  ['/crm/projects', 'Projects'],
  ['/crm/sales-orders', 'Sales orders'],
  ['/crm/pipelines', 'Enquiry pipelines'],
  ['/crm/quotation-templates', 'Quotation templates'],
  ['/finance/docs/sales-invoices', 'Invoices'],
  ['/finance/pro-forma', 'Pro-forma invoices'],
  ['/finance/docs/receipts', 'Payments received'],
  ['/finance/customer-advances', 'Customer advances'],
  ['/finance/customer-refunds', 'Customer refunds'],
  ['/finance/receivables', 'Receivables'],
  ['/finance/credit-policies', 'Credit policies'],
  ['/ops/jobs', 'Jobs'],
  ['/ops/fleet', 'Fleet & trips'],
  ['/ops/warehouse', 'Warehouse'],
  ['/ops/warehouse/stock', 'Stock on hand'],
  ['/ops/warehouse/lots', 'Lots & expiry'],
  ['/ops/warehouse/pallets', 'Pallets'],
  ['/ops/warehouse/ageing', 'Stock ageing'],
  ['/ops/warehouse/items', 'Items'],
  ['/ops/warehouse/documents', 'Warehouse documents'],
  ['/ops/warehouse/reconciliations', 'Stock reconciliation'],
  ['/ops/warehouse/period-statement', 'Stock statement'],
  ['/ops/warehouse/damage-report', 'Damage report'],
  ['/ops/warehouse/storage-multi-site', 'Multi-site storage billing'],
  ['/ops/billing', 'Billing workbench'],
  ['/ops/exceptions', 'Exceptions'],
  ['/data/vendors', 'Vendors'],
  ['/ops/purchase-orders', 'Purchase orders'],
  ['/finance/docs/purchase-invoices', 'Bills'],
  ['/ops/vendor-invoice-matching', 'Vendor invoice matching'],
  ['/ops/purchase-variances', 'Purchase variances'],
  ['/finance/docs/vendor-payments', 'Payments made, Vendor advances, Vendor refunds'],
  ['/finance/vendor-advances', 'Payments made, Vendor advances, Vendor refunds'],
  ['/finance/vendor-refunds', 'Payments made, Vendor advances, Vendor refunds'],
  ['/finance/payables', 'Payables'],
  ['/data/company-bank-accounts', 'Bank & cash accounts'],
  ['/finance/remittance-accounts', 'Remittance accounts'],
  ['/finance/bank-statements', 'Bank statements'],
  ['/finance/bank-reconciliation', 'Bank reconciliation'],
  ['/finance/received-cheques', 'Cheques received, Cheques issued, Contra, Vendor bank accounts'],
  ['/finance/issued-cheques', 'Cheques received, Cheques issued, Contra, Vendor bank accounts'],
  ['/finance/contra-vouchers', 'Cheques received, Cheques issued, Contra, Vendor bank accounts'],
  ['/finance/vendor-bank-accounts', 'Cheques received, Cheques issued, Contra, Vendor bank accounts'],
  ['/finance', 'Finance workbench'],
  ['/finance/docs/journal-vouchers', 'Journals and Journal register'],
  ['/finance/journals', 'Journals and Journal register'],
  ['/data/chart-of-accounts', 'Chart of accounts, Cost centres'],
  ['/data/cost-centres', 'Chart of accounts, Cost centres'],
  ['/finance/opening-balances', 'Opening balances'],
  ['/finance/vat', 'VAT'],
  ['/finance/periods', 'Periods & closing'],
  ['/data/fx-rates', 'Exchange rates'],
  ['/finance/reports', 'Financial reports'],
  ['/settings', 'Company profile & setup status'],
  ['/admin/users', 'Users'],
  ['/admin/roles', 'Roles & permissions'],
  ['/admin/privilege', 'Privilege approvals'],
  ['/admin/portal', 'Portal access, Portal administration'],
  ['/admin/security-audit', 'Security audit, Sign-in security'],
  ['/account/security', 'Security audit, Sign-in security'],
  ['/notifications', 'Notifications & automation'],
  ['/admin/automation', 'Notifications & automation'],
  ['/imports', 'Data imports'],
  ['/reports', 'Reports'],
  ['/documents', 'Documents'],
];

const ALL: HelpScreen[] = HELP_MODULES.flatMap((m) => m.screens);
const BY_NAME = new Map(ALL.map((s) => [s.n, s]));

/** Help for a master list opened under /data that has no screen of its own above. */
const MASTERS_HELP: HelpScreen = {
  n: 'Masters',
  p: 'Side menu → Masters',
  w: `Lists the rest of the app picks from, grouped by area: ${Object.keys(HELP_MASTERS).join(', ')}.`,
  s: [
    'Open Masters, search the name, click New to add or the row icons to edit or deactivate.',
    'Deactivate instead of deleting when a record is already used on documents.',
    'If New or Edit is missing, your role has view but not manage permission for that master.',
  ],
  perm: 'each master has view and manage',
};

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Help for the screen at `pathname`, or undefined when the guide has no entry for it. */
export function helpFor(pathname: string): HelpScreen | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  const hit = ROUTES.filter(([p]) => under(path, p)).sort((a, b) => b[0].length - a[0].length)[0];
  if (hit) return BY_NAME.get(hit[1]);
  return under(path, '/data') ? MASTERS_HELP : undefined;
}

/** Every route entry names a real help screen (checked by tests). */
export const HELP_ROUTE_NAMES = ROUTES.map(([, n]) => n);
