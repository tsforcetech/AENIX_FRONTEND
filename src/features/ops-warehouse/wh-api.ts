import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { Tone } from '@/shared/ui/Badge';
import type { LookupSpec } from '@/features/master-data/registry';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';

/**
 * Warehouse (OP010) — FE-INT-03-D. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Warehouse/Endpoints/WarehouseEndpoints.cs (group /api/v1/operations/warehouse)
 *   backend/src/Aenix.Modules/Warehouse/Application/DTOs/WarehouseDtos.cs, Domain/WarehouseModels.cs
 *   backend/src/Aenix.Modules/StorageBilling/Endpoints (capacity, usage, storage/handling billing)
 * Responses are whole domain records (camelCase); view-models below are provisional (API-ISS-008).
 * Stock is never negative: the server rejects any movement that would make a balance negative.
 * Several actions take the concurrency stamp in the query string (confirm, submit, issue, review,
 * cancel, location deactivate) — see `withQuery`.
 */
export const WH = '/api/v1/operations/warehouse';
export const WH_PERM = (p: string) => `operations.warehouse.${p}`;
export const whPath = (kind: string, id: string, sub = '') => `${WH}/${kind}/${encodeURIComponent(id)}${sub}`;

/** Appends query parameters (stamps and reasons the server binds from the query). */
export const withQuery = (path: string, q: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};

export interface Register<T> {
  items: T[];
  totalCount: number;
}

/** InboundRegisterItemDto (WarehouseDtos.cs L117). The register reads product lists only. */
export interface InboundRow {
  productListId: string | null;
  plNumber: string | null;
  /** Linked goods receipt (handoff v1.7 §6.2, LIVE-016): a product list can have several, one row each. */
  grnId?: string | null;
  grnNumber?: string | null;
  receiptDateUtc?: string | null;
  verificationStatus?: string | null;
  postingStatus?: string | null;
  customerId: string | null;
  warehouseId: string;
  operatorType: string | null;
  jobId: string | null;
  shipmentReference: string | null;
  expectedArrivalUtc: string | null;
  totalExpectedBaseQty: number;
  totalReportedBaseQty: number;
  totalVerifiedBaseQty: number;
  pendingBaseQty: number;
  receiptStatus: string | null;
  openDiscrepancyCount: number;
  lastActivityAtUtc: string;
}

/** OutboundRegisterItemDto (WarehouseDtos.cs L437). */
export interface OutboundRow {
  outboundRequestId: string;
  requestNumber: string;
  customerId: string;
  warehouseId: string;
  jobId: string | null;
  destinationAddress: string | null;
  totalRequestedBaseQty: number;
  totalApprovedBaseQty: number;
  totalReservedBaseQty: number;
  totalDispatchedBaseQty: number;
  totalDeliveredBaseQty: number;
  outstandingBaseQty: number;
  approvalStatus: string;
  reservationStatus: string;
  dispatchStatus: string;
  deliveryStatus: string;
  openDiscrepancyCount: number;
  lastActivityAtUtc: string;
}

/** `{ header, lines }` detail DTOs (ProductListDetailDto, GrnDetailDto, ReleaseOrderDetailDto, …). */
export interface Detail {
  header: Row & { id: string; concurrencyStamp: string };
  lines: Row[];
  allocations?: Row[];
  /** GoodsVerificationEvent[] on a GRN (pallet splits carry `palletReference`, BE-174). */
  verificationEvents?: Row[];
  reservations?: Row[];
  hasInsufficientStockWarning?: boolean;
  availabilityWarnings?: string[] | null;
}

/** ProductMaster (WarehouseModels.cs L186). */
export interface Product {
  id: string;
  stockOwnerCustomerId: string;
  customerSku: string;
  description: string;
  baseUomCode: string;
  trackBatch: boolean;
  trackExpiry: boolean;
  trackSerial: boolean;
  isActive: boolean;
}

/** AvailableStockItemDto (WarehouseDtos.cs L544). */
export interface AvailableStock {
  stockIdentityId: string;
  stockOwnerCustomerId: string;
  warehouseId: string;
  productId: string;
  customerSku: string;
  baseUomCode: string;
  conditionCode: string;
  batchLot: string | null;
  expiryDate: string | null;
  serialNumber: string | null;
  warehouseLocationId: string | null;
  physicalOnHand: number;
  eligibleQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  isExpired: boolean;
}

/** WarehouseLocation (WarehouseModels.cs L110). */
export interface WhLocation {
  id: string;
  warehouseId: string;
  zoneId: string | null;
  code: string;
  name: string;
  locationType: string;
  isActive: boolean;
  concurrencyStamp: string;
}

export const WAREHOUSE: LookupSpec = { resource: 'warehouses', value: 'id' };
export const CUSTOMER: LookupSpec = { resource: 'customers', value: 'id' };
export const VENDOR: LookupSpec = { resource: 'vendors', value: 'id' };
export const UOM: LookupSpec = { resource: 'uoms', value: 'code' };

/** Stock condition codes used by the server (WarehouseModels.cs L47–L54). */
export const CONDITIONS = ['GOOD', 'DAMAGED', 'QUARANTINE', 'HELD', 'EXPIRED'] as const;
export const OPERATOR_TYPES = ['Internal', 'Vendor'] as const;
export const SELECTION = ['FIFO', 'FEFO', 'Explicit'] as const;
export const DISCREPANCY_STATUSES = ['Open', 'Investigating', 'DispositionRecorded', 'Closed'] as const;
export const PL_STATUSES = ['Draft', 'Imported', 'Confirmed', 'Closed'] as const;
export const OUT_STATUSES = ['Draft', 'Submitted', 'PartiallyApproved', 'Approved', 'Cancelled'] as const;
export const MOVEMENT_TYPES = [
  'VerifiedReceipt',
  'InboundCorrection',
  'ConditionReclassification',
  'PutawayMove',
  'VerifiedDispatch',
  'GoodsReturn',
  'TransferDispatch',
  'TransferReceipt',
  'StockAdjustment',
] as const;

export const words = (s: unknown) => String(s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');
export const qty = (v: unknown) =>
  v == null || v === '' ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 4 });

const TONES: Record<string, Tone> = {
  Draft: 'neutral',
  Imported: 'info',
  Confirmed: 'info',
  Submitted: 'info',
  Reported: 'info',
  Pending: 'warning',
  PendingVerification: 'warning',
  PartiallyVerified: 'warning',
  PartiallyApproved: 'warning',
  PartiallyReserved: 'warning',
  PartiallyPosted: 'warning',
  PartiallyReceived: 'warning',
  PartiallyDispatched: 'warning',
  PartiallyDelivered: 'warning',
  PartiallyConsumed: 'warning',
  Unreserved: 'neutral',
  Unposted: 'neutral',
  Approved: 'success',
  Verified: 'success',
  VerifiedPosted: 'success',
  Posted: 'success',
  Reserved: 'brand',
  Issued: 'brand',
  InProgress: 'brand',
  Counted: 'info',
  Reviewed: 'success',
  Prepared: 'warning',
  Dispatched: 'brand',
  Delivered: 'success',
  Received: 'success',
  FullyReceived: 'success',
  Active: 'success',
  Consumed: 'neutral',
  Released: 'neutral',
  Expired: 'neutral',
  Corrected: 'info',
  Open: 'danger',
  Investigating: 'warning',
  DispositionRecorded: 'info',
  Closed: 'neutral',
  Cancelled: 'neutral',
  CancelledRemainder: 'neutral',
  Rejected: 'danger',
  RejectedEvidence: 'danger',
  Preview: 'info',
  Ready: 'success',
  Incomplete: 'warning',
  Superseded: 'neutral',
};
export const whTone = (s: unknown): Tone => TONES[String(s)] ?? 'neutral';

export const whKey = ['ops', 'warehouse'] as const;

/** GET anything under the warehouse group (and its StorageBilling routes). */
export function useWhGet<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [...whKey, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const useWhWrite = () => useOpsWrite(whKey);

/** Products for one customer (GET /masters/products?customerId=). */
export function useProducts(customerId: string, enabled = true) {
  return useWhGet<Product[]>(withQuery(`${WH}/masters/products`, { customerId }), enabled && !!customerId);
}

/** Active locations of a warehouse (GET /masters/locations/{warehouseId}). */
export function useLocations(warehouseId: string, enabled = true) {
  return useWhGet<WhLocation[]>(
    `${WH}/masters/locations/${encodeURIComponent(warehouseId)}`,
    enabled && !!warehouseId,
  );
}

/** Available stock lines (stock identities with SKU, batch and location). */
export function useAvailable(
  q: { customerId?: string; warehouseId?: string; includeRestricted?: string },
  enabled = true,
) {
  return useWhGet<AvailableStock[]>(withQuery(`${WH}/stock/available`, q), enabled);
}

export const stockLabel = (s: AvailableStock) =>
  [
    s.customerSku,
    s.conditionCode,
    s.batchLot ? `batch ${s.batchLot}` : '',
    s.expiryDate ? `exp ${s.expiryDate}` : '',
    s.serialNumber ? `S/N ${s.serialNumber}` : '',
    `${qty(s.availableQuantity)} ${s.baseUomCode} free`,
  ]
    .filter(Boolean)
    .join(' · ');

/** datetime-local / date input → request value. */
export const isoOrNull = (v: string | undefined) => (v ? new Date(v).toISOString() : null);

/** One register row per product list × goods receipt; the key must include the GRN (never dedupe by PL). */
export const inboundRowKey = (r: Pick<InboundRow, 'productListId' | 'grnId'>, i: number) =>
  `${r.productListId ?? 'none'}:${r.grnId ?? 'none'}:${i}`;

/** Distinct product lists among register rows (rows repeat a product list once per linked GRN). */
export function distinctProductLists<T extends Pick<InboundRow, 'productListId'>>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (!r.productListId || seen.has(r.productListId)) return false;
    seen.add(r.productListId);
    return true;
  });
}
