import type { Row } from '@/features/ops-shared/ops-ui';

/**
 * BE-045: the eight warehouse document lists (GET /operations/warehouse/{kind}). Each list is paged and
 * scoped by the server (warehouseId, customerId, documentNumber, status, fromDate, toDate, page, pageSize)
 * and answers PagedWarehouseResponse<T> { items, totalCount, page, pageSize }. They replace the
 * browser-local "recent documents" list; nothing about these documents is kept in web storage any more.
 */
export type DocKind =
  | 'grns'
  | 'release-orders'
  | 'dispatches'
  | 'pods'
  | 'returns'
  | 'transfers'
  | 'stock-counts'
  | 'stock-adjustments';

export interface DocListSpec {
  /** Plural, for the list title and menu. */
  title: string;
  /** Singular, for row actions. */
  label: string;
  /** Detail route of one document. */
  route: string;
  /** Header field holding the document number. */
  numberField: string;
  /** Header field holding the warehouse (transfers have two). */
  warehouseField: string;
  /** Header field holding the customer (stock owner), when the document has one. */
  customerField?: string;
  /**
   * Header field with the status shown in the list. Status filter values are taken from the documents
   * the server returned (no status list is published for these documents).
   */
  statusField: string;
  /** Date shown in the list. */
  dateField: string;
  dateLabel: string;
  /** Permission the list endpoint checks (WarehouseEndpoints.cs BE-045). UX only. */
  permission: string;
}

export const DOC_LISTS: Record<DocKind, DocListSpec> = {
  grns: {
    title: 'Goods receipts',
    label: 'Goods receipt (GRN)',
    route: '/ops/warehouse/grns/$id',
    numberField: 'grnNumber',
    warehouseField: 'warehouseId',
    customerField: 'customerId',
    statusField: 'receiptStatus',
    dateField: 'receiptDateUtc',
    dateLabel: 'Received',
    permission: 'grn_view',
  },
  'release-orders': {
    title: 'Release orders',
    label: 'Release order',
    route: '/ops/warehouse/release-orders/$id',
    numberField: 'releaseNumber',
    warehouseField: 'warehouseId',
    customerField: 'customerId',
    statusField: 'status',
    dateField: 'plannedReleaseDateUtc',
    dateLabel: 'Planned release',
    permission: 'outbound_view',
  },
  dispatches: {
    title: 'Dispatches',
    label: 'Dispatch',
    route: '/ops/warehouse/dispatches/$id',
    numberField: 'dispatchNumber',
    warehouseField: 'warehouseId',
    customerField: 'customerId',
    statusField: 'status',
    dateField: 'actualDispatchDateUtc',
    dateLabel: 'Dispatched',
    permission: 'outbound_view',
  },
  pods: {
    title: 'Proofs of delivery',
    label: 'Proof of delivery',
    route: '/ops/warehouse/pods/$id',
    numberField: 'podNumber',
    warehouseField: 'warehouseId',
    customerField: 'customerId',
    statusField: 'verificationStatus',
    dateField: 'deliveryDateUtc',
    dateLabel: 'Delivered',
    permission: 'outbound_view',
  },
  returns: {
    title: 'Returns',
    label: 'Return',
    route: '/ops/warehouse/returns/$id',
    numberField: 'returnNumber',
    warehouseField: 'destinationWarehouseId',
    customerField: 'customerId',
    statusField: 'verificationStatus',
    dateField: 'createdAtUtc',
    dateLabel: 'Recorded',
    permission: 'outbound_view',
  },
  transfers: {
    title: 'Transfers',
    label: 'Transfer',
    route: '/ops/warehouse/transfers/$id',
    numberField: 'transferNumber',
    warehouseField: 'sourceWarehouseId',
    customerField: 'stockOwnerCustomerId',
    statusField: 'status',
    dateField: 'createdAtUtc',
    dateLabel: 'Created',
    permission: 'outbound_view',
  },
  'stock-counts': {
    title: 'Stock counts',
    label: 'Stock count',
    route: '/ops/warehouse/stock-counts/$id',
    numberField: 'countNumber',
    warehouseField: 'warehouseId',
    customerField: 'ownerCustomerId',
    statusField: 'status',
    dateField: 'createdAtUtc',
    dateLabel: 'Started',
    permission: 'stock_inquiry',
  },
  'stock-adjustments': {
    title: 'Stock adjustments',
    label: 'Stock adjustment',
    route: '/ops/warehouse/stock-adjustments/$id',
    numberField: 'adjustmentNumber',
    warehouseField: 'warehouseId',
    customerField: 'stockOwnerCustomerId',
    statusField: 'status',
    dateField: 'createdAtUtc',
    dateLabel: 'Prepared',
    permission: 'stock_inquiry',
  },
};

export const DOC_KINDS = Object.keys(DOC_LISTS) as DocKind[];
export const isDocKind = (k: unknown): k is DocKind => typeof k === 'string' && k in DOC_LISTS;

/** PagedWarehouseResponse<T>. */
export interface PagedDocs {
  items: Row[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface DocListFilter {
  warehouseId?: string;
  customerId?: string;
  documentNumber?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  page: number;
  pageSize: number;
}

/** Query for one list; empty values are left out, and the customer filter only goes to lists that have one. */
export function docListQuery(kind: DocKind, f: DocListFilter): Record<string, string | undefined> {
  const spec = DOC_LISTS[kind];
  const v = (s: string | undefined) => (s && s.trim() ? s.trim() : undefined);
  return {
    warehouseId: v(f.warehouseId),
    customerId: spec.customerField ? v(f.customerId) : undefined,
    documentNumber: v(f.documentNumber),
    status: v(f.status),
    fromDate: v(f.fromDate),
    toDate: v(f.toDate),
    page: String(Math.max(1, f.page)),
    pageSize: String(f.pageSize),
  };
}
