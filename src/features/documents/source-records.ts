import { formatDate } from '@/shared/utils/format';

/**
 * Where the "Print / generate" dialog can search for the record a document is printed from.
 * Only list endpoints that already exist in the contract and are wired elsewhere in the app are used;
 * the document renderer's type codes come from DocumentSourceResolver.cs:87-190. Types without a
 * searchable list here are printed from their own screen (the host passes the record id).
 */
export interface RecordSource {
  key: string;
  /** Singular noun for the record ("job", "quotation"). */
  noun: string;
  /** SourceResourceType the server stores on artifacts and attachments (DocumentSourceResolver.cs). */
  resourceType: string;
  path: string;
  /** Query parameter the list endpoint filters by; omitted = the first page is filtered in the browser. */
  searchParam?: string;
  permission: string;
  label: (row: Record<string, unknown>) => string;
  hint: (row: Record<string, unknown>) => string;
}

const s = (v: unknown) => (v == null ? '' : String(v));
const join = (...parts: unknown[]) => parts.map(s).filter(Boolean).join(' · ');

export const RECORD_SOURCES: Record<string, RecordSource> = {
  quotation: {
    key: 'quotation',
    noun: 'quotation',
    resourceType: 'Quotation',
    path: '/api/v1/commercial/quotations',
    permission: 'commercial.quotation.view',
    label: (r) => s(r.quotationNumber) || 'Quotation',
    hint: (r) => join(r.customerName, formatDate(s(r.quotationDate)), r.status),
  },
  contract: {
    key: 'contract',
    noun: 'contract',
    resourceType: 'Contract',
    path: '/api/v1/commercial/contracts',
    permission: 'commercial.contract.view',
    label: (r) => join(r.contractNumber, r.contractName) || 'Contract',
    hint: (r) => join(r.customerName, r.status),
  },
  salesOrder: {
    key: 'salesOrder',
    noun: 'sales order',
    resourceType: 'SalesOrder',
    path: '/api/v1/commercial/sales-orders',
    searchParam: 'search',
    permission: 'commercial.sales_order.view',
    label: (r) => s(r.orderNumber) || 'Sales order',
    hint: (r) => join(r.customerName, formatDate(s(r.orderDate)), r.commercialStatus),
  },
  job: {
    key: 'job',
    noun: 'job',
    resourceType: 'Job',
    path: '/api/v1/operations/jobs',
    searchParam: 'search',
    permission: 'operations.job.view',
    label: (r) => s(r.jobNumber) || 'Job',
    hint: (r) => join(r.customerName, formatDate(s(r.jobDate)), r.operationalStatus),
  },
  purchaseOrder: {
    key: 'purchaseOrder',
    noun: 'purchase order',
    resourceType: 'PurchaseOrder',
    path: '/api/v1/operations/purchase-orders',
    searchParam: 'poNumber',
    permission: 'operations.procurement.po_view',
    label: (r) => s(r.poNumber) || 'Purchase order',
    hint: (r) => join(r.vendorName, formatDate(s(r.poDate)), r.status),
  },
  customer: {
    key: 'customer',
    noun: 'customer',
    resourceType: 'Customer',
    path: '/api/v1/master/customers',
    searchParam: 'search',
    permission: 'master.customer.view',
    label: (r) => s(r.name) || s(r.code) || 'Customer',
    hint: (r) => join(r.code, r.city),
  },
  vendor: {
    key: 'vendor',
    noun: 'vendor',
    resourceType: 'Vendor',
    path: '/api/v1/master/vendors',
    searchParam: 'search',
    permission: 'master.vendor.view',
    label: (r) => s(r.name) || s(r.code) || 'Vendor',
    hint: (r) => join(r.code, r.city),
  },
};

/** Renderer document type code → searchable record list. */
const BY_DOCUMENT_TYPE: Record<string, string> = {
  QUOTATION: 'quotation',
  CONTRACT: 'contract',
  SALES_ORDER: 'salesOrder',
  SERVICE_ORDER: 'salesOrder',
  JOB_CARD: 'job',
  WORK_ORDER: 'job',
  JOB_COMPLETION_CERTIFICATE: 'job',
  PURCHASE_ORDER: 'purchaseOrder',
  CUSTOMER_STATEMENT: 'customer',
  STOCK_STATEMENT: 'customer',
  VENDOR_STATEMENT: 'vendor',
};

export function recordSourceFor(documentTypeCode: string | null | undefined): RecordSource | undefined {
  const key = documentTypeCode ? BY_DOCUMENT_TYPE[documentTypeCode.trim().toUpperCase()] : undefined;
  return key ? RECORD_SOURCES[key] : undefined;
}

/** Query string for a record search (first page of 20, server filter when the list supports one). */
export function recordSearchPath(src: RecordSource, text: string): string {
  const p = new URLSearchParams();
  if (src.searchParam && text.trim()) p.set(src.searchParam, text.trim());
  p.set('page', '1');
  p.set('pageSize', src.searchParam ? '20' : '100');
  return `${src.path}?${p.toString()}`;
}

/** Rows of a list response, and the browser-side filter for lists the server cannot search. */
export function recordRows(src: RecordSource, data: unknown, text: string): Record<string, unknown>[] {
  const rows = (
    Array.isArray(data) ? data : ((data as { items?: unknown[] } | undefined)?.items ?? [])
  ) as Record<string, unknown>[];
  const t = text.trim().toLowerCase();
  if (src.searchParam || !t) return rows;
  return rows.filter((r) => `${src.label(r)} ${src.hint(r)}`.toLowerCase().includes(t));
}
