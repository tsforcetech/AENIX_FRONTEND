import { createMemoryHistory, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { LoginPage } from '@/features/auth/LoginPage';
import { HomePage } from '@/features/home/HomePage';
import { enquiriesRoutes } from '@/features/enquiries/routes';
import { quotationsRoutes } from '@/features/quotations/routes';
import { salesOrdersRoutes } from '@/features/sales-orders/routes';
import { purchaseOrdersRoutes } from '@/features/purchase-orders/routes';
import { paymentsRoutes } from '@/features/payments/routes';
import { contractsRoutes } from '@/features/contracts/routes';
import { workOrdersRoutes } from '@/features/work-orders/routes';
import { warehouseRoutes } from '@/features/warehouse/routes';
import { storageBillingRoutes } from '@/features/storage-billing/routes';
import { invoicesRoutes } from '@/features/invoices/routes';
import { vendorBillsRoutes } from '@/features/vendor-bills/routes';
import { collectionsRoutes } from '@/features/collections/routes';
import { accountingRoutes } from '@/features/accounting/routes';
import { customersRoutes } from '@/features/customers/routes';
import { vendorsRoutes } from '@/features/vendors/routes';
import { servicesRoutes } from '@/features/services/routes';
import { reportsRoutes } from '@/features/reports/routes';
import { insightsRoutes } from '@/features/insights/routes';
import { settingsRoutes } from '@/features/settings/routes';
import { portalPublicRoutes, portalRoutes } from '@/features/portal/routes';
import { fleetRoutes } from '@/features/fleet/routes';
import { approvalsRoutes } from '@/features/approvals/routes';
import { auditRoutes } from '@/features/audit/routes';
import { variancesRoutes } from '@/features/variances/routes';
import { expensesRoutes } from '@/features/expenses/routes';
import { fixedAssetsRoutes } from '@/features/fixed-assets/routes';
import { mastersRoutes } from '@/features/masters/routes';
import { masterDataRoutes } from '@/features/master-data/routes';
import { opsJobsRoutes } from '@/features/ops-jobs/routes';
import { identityAdminRoutes } from '@/features/identity-admin/routes';
import { accountSecurityRoutes } from '@/features/account-security/routes';
import { helpRoutes } from '@/features/help/routes';
import { opsFleetRoutes } from '@/features/ops-fleet/routes';
import { opsWarehouseRoutes } from '@/features/ops-warehouse/routes';
import { opsBillingRoutes } from '@/features/ops-billing/routes';
import { opsExceptionsRoutes } from '@/features/ops-exceptions/routes';
import { pricingRoutes } from '@/features/pricing-rates/routes';
import { commercialRoutes } from '@/features/commercial/routes';
import { financeRoutes } from '@/features/finance/routes';
import { opsPurchaseOrderRoutes } from '@/features/ops-purchase-orders/routes';
import { myWorkRoutes } from '@/features/my-work/routes';
import { projectsRoutes } from '@/features/projects/routes';
import { billingRoutes } from '@/features/billing/routes';
import { accountsRoutes } from '@/features/accounts/routes';
import { notificationsRoutes } from '@/features/notifications/routes';
import { automationRoutes } from '@/features/automation/routes';
import { documentsRoutes } from '@/features/documents/routes';
import { importsRoutes } from '@/features/imports/routes';
import { appLayoutRoute, rootRoute } from './routes-base';

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/home' });
  },
});

/** Only same-app paths are accepted as a post-login redirect (no open redirect). */
export function validateLoginSearch(search: Record<string, unknown>): { redirect?: string } {
  const r = search.redirect;
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/login')
    ? { redirect: r.slice(0, 500) }
    : {};
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'login',
  validateSearch: validateLoginSearch,
  component: LoginPage,
});
const homeRoute = createRoute({ getParentRoute: () => appLayoutRoute, path: 'home', component: HomePage });

const p = appLayoutRoute;
const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  ...portalPublicRoutes(rootRoute),
  appLayoutRoute.addChildren([
    homeRoute,
    ...enquiriesRoutes(p),
    ...quotationsRoutes(p),
    ...salesOrdersRoutes(p),
    ...purchaseOrdersRoutes(p),
    ...paymentsRoutes(p),
    ...contractsRoutes(p),
    ...workOrdersRoutes(p),
    ...warehouseRoutes(p),
    ...storageBillingRoutes(p),
    ...invoicesRoutes(p),
    ...vendorBillsRoutes(p),
    ...collectionsRoutes(p),
    ...accountingRoutes(p),
    ...customersRoutes(p),
    ...vendorsRoutes(p),
    ...servicesRoutes(p),
    ...reportsRoutes(p),
    ...insightsRoutes(p),
    ...settingsRoutes(p),
    ...portalRoutes(p),
    ...fleetRoutes(p),
    ...approvalsRoutes(p),
    ...auditRoutes(p),
    ...variancesRoutes(p),
    ...expensesRoutes(p),
    ...fixedAssetsRoutes(p),
    ...masterDataRoutes(p),
    ...opsJobsRoutes(p),
    ...opsPurchaseOrderRoutes(p),
    ...opsFleetRoutes(p),
    ...opsWarehouseRoutes(p),
    ...opsBillingRoutes(p),
    ...opsExceptionsRoutes(p),
    ...pricingRoutes(p),
    ...financeRoutes(p),
    ...commercialRoutes(p),
    ...identityAdminRoutes(p),
    ...accountSecurityRoutes(p),
    ...helpRoutes(p),
    ...mastersRoutes(p),
    ...myWorkRoutes(p),
    ...projectsRoutes(p),
    ...billingRoutes(p),
    ...accountsRoutes(p),
    ...notificationsRoutes(p),
    ...automationRoutes(p),
    ...documentsRoutes(p),
    ...importsRoutes(p),
  ]),
]);

// The shareable single-file preview runs in a sandboxed frame whose URL is not the app's, so it routes in memory.
const history =
  import.meta.env.VITE_ROUTER_HISTORY === 'memory'
    ? createMemoryHistory({ initialEntries: ['/login'] })
    : undefined;

// Served under a sub-path when deployed that way (e.g. GitHub Pages /AENIX_FRONTEND/app/); "/" otherwise.
const basepath = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

export const router = createRouter({
  routeTree,
  history,
  basepath,
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
