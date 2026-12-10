import { formatDate } from '@/shared/utils/format';
import { PORTAL, PP } from './portal-api';
import type { PortalKind, RecordSource } from './portal-ui';

const s = (v: unknown) => (v == null ? '' : String(v));

/**
 * Where a party's own records come from, per record type the server accepts as a document,
 * message or problem source (PortalSourceOwnershipResolver.cs). Every id is picked from a list the
 * server returned for the signed-in party.
 */
export const RECORD_SOURCES: Record<PortalKind, RecordSource[]> = {
  customer: [
    {
      value: 'Job',
      label: 'Job',
      path: `${PORTAL}/customer/jobs`,
      perm: PP.c.job,
      option: (r) => ({
        value: s(r.id),
        label: [s(r.jobNumber), s(r.serviceSummary)].filter(Boolean).join(' · '),
      }),
    },
    {
      value: 'Quotation',
      label: 'Quotation',
      path: `${PORTAL}/customer/quotations`,
      perm: PP.c.quotationView,
      option: (r) => ({ value: s(r.id), label: s(r.quotationNumber) }),
    },
    {
      value: 'Enquiry',
      label: 'Enquiry',
      path: `${PORTAL}/customer/enquiries`,
      perm: PP.c.enquiryView,
      option: (r) => ({
        value: s(r.id),
        label: [s(r.enquiryNumber), s(r.subject)].filter(Boolean).join(' · '),
      }),
    },
    {
      value: 'Contract',
      label: 'Contract',
      path: `${PORTAL}/customer/contracts`,
      perm: PP.c.contract,
      option: (r) => ({ value: s(r.id), label: s(r.contractNumber) }),
    },
    {
      value: 'Project',
      label: 'Project',
      path: `${PORTAL}/customer/projects`,
      perm: PP.c.project,
      option: (r) => ({
        value: s(r.id),
        label: [s(r.projectCode), s(r.projectName)].filter(Boolean).join(' · '),
      }),
    },
    {
      value: 'ServiceOrder',
      label: 'Service order',
      path: `${PORTAL}/customer/service-orders`,
      perm: PP.c.serviceOrder,
      option: (r) => ({ value: s(r.id), label: `${s(r.orderNumber)} · ${formatDate(s(r.orderDate))}` }),
    },
    {
      value: 'SalesInvoice',
      label: 'Invoice',
      path: `${PORTAL}/customer/invoices`,
      perm: PP.c.invoice,
      option: (r) => ({ value: s(r.id), label: `${s(r.invoiceNumber)} · ${formatDate(s(r.invoiceDate))}` }),
    },
    {
      value: 'CustomerReceipt',
      label: 'Receipt',
      path: `${PORTAL}/customer/receipts`,
      perm: PP.c.statement,
      option: (r) => ({ value: s(r.id), label: `${s(r.receiptNumber)} · ${formatDate(s(r.receiptDate))}` }),
    },
  ],
  vendor: [
    {
      value: 'PurchaseOrder',
      label: 'Purchase order',
      path: `${PORTAL}/vendor/purchase-orders`,
      perm: PP.v.poView,
      option: (r) => ({ value: s(r.id), label: `${s(r.poNumber)} · ${formatDate(s(r.orderDate))}` }),
    },
    {
      value: 'Job',
      label: 'Job',
      path: `${PORTAL}/vendor/jobs`,
      perm: PP.v.job,
      option: (r) => ({
        value: s(r.id),
        label: [s(r.jobNumber), s(r.serviceScopeSummary)].filter(Boolean).join(' · '),
      }),
    },
    {
      value: 'WarehouseRelease',
      label: 'Release order',
      path: `${PORTAL}/vendor/warehouse/release-orders`,
      perm: PP.v.warehouse,
      option: (r) => ({ value: s(r.id), label: `${s(r.releaseNumber)} · ${s(r.warehouseName)}` }),
    },
    {
      value: 'VendorPayment',
      label: 'Payment',
      path: `${PORTAL}/vendor/payments`,
      perm: PP.v.payment,
      option: (r) => ({ value: s(r.id), label: `${s(r.paymentNumber)} · ${formatDate(s(r.paymentDate))}` }),
    },
  ],
};

export const recordTypeLabel = (kind: PortalKind, t: string) =>
  RECORD_SOURCES[kind].find((x) => x.value === t)?.label ?? t.replace(/([a-z])([A-Z])/g, '$1 $2');
