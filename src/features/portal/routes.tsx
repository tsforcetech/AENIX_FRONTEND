import { createRoute } from '@tanstack/react-router';
type ComponentType = () => React.ReactNode;
import type { AppParentRoute, rootRoute } from '@/app/routes-base';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { CustomerApprovalsPage, CustomerInvoicesPage, CustomerPortalHome } from './CustomerPortalPages';
import { VendorPoPrintPage } from './VendorExtras';
import { VendorAssignmentsPage, VendorBillsPage, VendorPortalHome } from './VendorPortalPages';
import { AcceptInvitationPage } from './live/AcceptInvitationPage';
import * as Cu from './live/CustomerLive';
import { CustomerDamageReportPage, CustomerPeriodStatementPage } from './live/CustomerWarehouseReports';
import { PortalAdminPage, PortalSubmissionPage } from './live/PortalAdminPages';
import {
  PortalDocumentsPage,
  PortalMessagesPage,
  PortalNotificationsPage,
  PortalReportProblemPage,
  PortalThreadPage,
} from './live/SharedPages';
import * as Ve from './live/VendorLive';

/** Prototype screen in prototype builds, API-wired screen in production (same path). */
const byMode = (proto: ComponentType, live: ComponentType): ComponentType => (PROTOTYPE_MODE ? proto : live);

const shared = (kind: 'customer' | 'vendor') => ({
  documents: () => <PortalDocumentsPage kind={kind} />,
  messages: () => <PortalMessagesPage kind={kind} />,
  thread: () => <PortalThreadPage kind={kind} />,
  notifications: () => <PortalNotificationsPage kind={kind} />,
  problem: () => <PortalReportProblemPage kind={kind} />,
});
const cs = shared('customer');
const vs = shared('vendor');

/**
 * Portal routes. Party scope comes from the server session only — no party ids in paths or search
 * (record ids in a path are re-checked against the caller's party by the server).
 */
export function portalRoutes(parent: AppParentRoute) {
  const r = <P extends string>(path: P, component: ComponentType) =>
    createRoute({ getParentRoute: () => parent, path, component });
  return [
    // Customer portal (live: FE-INT-07-E)
    r('portal', byMode(CustomerPortalHome, Cu.CustomerDashboardPage)),
    r('portal/approvals', CustomerApprovalsPage),
    r('portal/invoices', byMode(CustomerInvoicesPage, Cu.CustomerInvoicesPage)),
    r('portal/enquiries', Cu.CustomerEnquiriesPage),
    r('portal/quotations', Cu.CustomerQuotationsPage),
    r('portal/quotations/$id', Cu.CustomerQuotationPage),
    r('portal/contracts', Cu.CustomerContractsPage),
    r('portal/projects', Cu.CustomerProjectsPage),
    r('portal/service-orders', Cu.CustomerServiceOrdersPage),
    r('portal/jobs', Cu.CustomerJobsPage),
    r('portal/stock', Cu.CustomerStockPage),
    r('portal/stock-statement', CustomerPeriodStatementPage),
    r('portal/damage-report', CustomerDamageReportPage),
    r('portal/statement', Cu.CustomerStatementPage),
    r('portal/report-problem', cs.problem),
    r('portal/documents', cs.documents),
    r('portal/messages', cs.messages),
    r('portal/messages/$threadId', cs.thread),
    r('portal/notifications', cs.notifications),
    // Vendor portal
    r('vendor-portal', byMode(VendorPortalHome, Ve.VendorDashboardPage)),
    r('vendor-portal/assignments', VendorAssignmentsPage),
    r('vendor-portal/bills', VendorBillsPage),
    r('vendor-portal/purchase-orders', Ve.VendorPurchaseOrdersPage),
    r('vendor-portal/purchase-orders/$id', byMode(VendorPoPrintPage, Ve.VendorPurchaseOrderPage)),
    r('vendor-portal/jobs', Ve.VendorJobsPage),
    r('vendor-portal/release-orders', Ve.VendorReleaseOrdersPage),
    r('vendor-portal/grn', Ve.VendorGrnPage),
    r('vendor-portal/invoices', Ve.VendorInvoiceSubmitPage),
    r('vendor-portal/payments', Ve.VendorPaymentsPage),
    r('vendor-portal/statement', Ve.VendorStatementPage),
    r('vendor-portal/report-problem', vs.problem),
    r('vendor-portal/documents', vs.documents),
    r('vendor-portal/messages', vs.messages),
    r('vendor-portal/messages/$threadId', vs.thread),
    r('vendor-portal/notifications', vs.notifications),
    // Internal portal administration (staff)
    r('admin/portal', PortalAdminPage),
    r('admin/portal/submissions/$id', PortalSubmissionPage),
  ] as const;
}

/** Public (no session) portal routes: invitation acceptance (AllowAnonymous in source). */
export function portalPublicRoutes(root: typeof rootRoute) {
  return [
    createRoute({ getParentRoute: () => root, path: 'accept-invitation', component: AcceptInvitationPage }),
  ] as const;
}
