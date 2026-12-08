import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { Tone } from '@/shared/ui/Badge';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';
import type { Paged } from '@/features/ops-jobs/jobs-api';

/**
 * Purchase orders (OP008) — FE-INT-03-B. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Procurement/Endpoints/ProcurementEndpoints.cs (group /api/v1/operations/purchase-orders)
 *   backend/src/Aenix.Modules/Procurement/Application/DTOs/ProcurementDtos.cs (response DTOs)
 *   backend/src/Aenix.Modules/Procurement/Domain/ProcurementModels.cs (statuses, child records)
 * The contract publishes request schemas only, so the view-models below are source-cited and
 * provisional (API-ISS-008). Access is vendor/customer/job-scoped on the server; the permission
 * codes used here only shape the UI. Buying costs are masked by the server without
 * operations.procurement.buying_price_view (CostVisible = false).
 */
export const POS = '/api/v1/operations/purchase-orders';
export const poPath = (id: string, sub = '') => `${POS}/${encodeURIComponent(id)}${sub}`;
export const PO_PERM = (p: string) => `operations.procurement.${p}`;

type Num = number | string;

/** PurchaseOrderListItemDto (ProcurementDtos.cs L23). */
export interface PurchaseOrderListItem {
  id: string;
  poNumber: string;
  poDate: string;
  vendorId: string;
  vendorCode: string | null;
  vendorName: string | null;
  customerId: string | null;
  jobId: string | null;
  jobNumber: string | null;
  sourceType: string;
  commercialStatus: string;
  vendorResponseStatus: string;
  fulfillmentStatus: string;
  matchingStatus: string;
  currency: string;
  agreedTotalAmount: Num | null;
  outstandingCommittedValue: Num | null;
  verifiedCompletedCost: Num | null;
  completedUninvoicedAmount: Num | null;
  ownerUserId: string;
  updatedAtUtc: string;
  costVisible: boolean;
}

/** PurchaseOrderLineDto (ProcurementDtos.cs L47). */
export interface PurchaseOrderLine extends Row {
  id: string;
  lineLineageId: string;
  versionNumber: number;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  description: string;
  jobId: string | null;
  vendorAssignmentId: string | null;
  orderedQuantity: Num;
  acceptedQuantity: Num;
  fulfilledQuantity: Num;
  cancelledQuantity: Num;
  remainingQuantity: Num;
  unitOfMeasure: string;
  currency: string | null;
  agreedUnitBuyingCost: Num | null;
  agreedCommercialAmount: Num | null;
  rateSourceType: string;
  buyingRateCardId: string | null;
  buyingRateLineId: string | null;
  buyingRateVersion: number | null;
  manualCostReason: string | null;
  vatCode: string | null;
  lineStatus: string;
  costVisible: boolean;
  concurrencyStamp: string;
}

/** PurchaseOrderDetailDto (ProcurementDtos.cs L79). Child lists are domain records (ProcurementModels.cs). */
export interface PurchaseOrder extends Row {
  id: string;
  poNumber: string;
  poDate: string;
  vendorId: string;
  vendorCode: string | null;
  vendorName: string | null;
  vendorContactId: string | null;
  vendorAddressId: string | null;
  sourceType: string;
  jobId: string | null;
  jobNumber: string | null;
  customerId: string | null;
  currency: string;
  commercialTermsId: string | null;
  paymentTermsId: string | null;
  plannedServiceStartUtc: string | null;
  plannedServiceEndUtc: string | null;
  deliveryLocation: string | null;
  procurementPurpose: string | null;
  ownerUserId: string;
  commercialStatus: string;
  vendorResponseStatus: string;
  fulfillmentStatus: string;
  matchingStatus: string;
  currentVersionNumber: number;
  agreedSubtotal: Num | null;
  vatCode: string | null;
  vatAmount: Num | null;
  agreedTotalAmount: Num | null;
  openCommittedAmount: Num | null;
  completedUninvoicedAmount: Num | null;
  issuedAtUtc: string | null;
  remarks: string | null;
  costVisible: boolean;
  concurrencyStamp: string;
  lines: PurchaseOrderLine[];
  vendorResponses: Row[];
  amendments: Row[];
  fulfillments: Row[];
}

/** VendorCostAndPaymentStatusDto (ProcurementDtos.cs L340). */
export interface PoCostStatus {
  currency: string;
  originalPoAmount: Num;
  currentAgreedPoAmount: Num;
  acceptedCommitmentAmount: Num;
  openUnfulfilledCommitmentAmount: Num;
  verifiedCompletedCostAmount: Num;
  completedUninvoicedAmount: Num;
  matchingPreparationAmount: Num;
  varianceUnderReviewAmount: Num;
  cancelledAmount: Num;
  postedPayableAvailable: boolean;
  availabilityMessage: string;
}

/** ProcurementStatuses (ProcurementModels.cs L6–L70). */
export const COMMERCIAL_STATUSES = [
  'Draft',
  'Submitted',
  'Approved',
  'Issued',
  'Cancelled',
  'Closed',
] as const;
export const RESPONSE_TYPES = ['Accepted', 'PartiallyAccepted', 'Rejected'] as const;
export const AMENDMENT_TYPES = [
  'RateChange',
  'QuantityChange',
  'ScopeChange',
  'AdditionalCharge',
  'TermsChange',
  'ScheduleChange',
  'CancelBalance',
  'VendorReplacement',
] as const;
/** ProcurementService.cs L1057–L1078: buying lines are priced from a rate card or manually. */
export const PO_RATE_SOURCES = ['BuyingRateCard', 'Manual'] as const;

export const statusLabel = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

export const poTone = (s: string): Tone =>
  (({
    Draft: 'neutral',
    Submitted: 'info',
    Approved: 'info',
    Issued: 'brand',
    Cancelled: 'neutral',
    Closed: 'success',
    NotSent: 'neutral',
    AwaitingResponse: 'warning',
    Accepted: 'success',
    PartiallyAccepted: 'warning',
    Rejected: 'danger',
    RenewedAcceptanceRequired: 'warning',
    Unfulfilled: 'neutral',
    PartiallyFulfilled: 'warning',
    Fulfilled: 'success',
    Unmatched: 'neutral',
    PartiallyMatched: 'warning',
    EvidencePending: 'warning',
    VariancePending: 'warning',
    ReadyForFinance: 'success',
    Activated: 'success',
    Pending: 'warning',
    Verified: 'success',
    PendingReview: 'warning',
    Matched: 'success',
  })[s] as Tone) ?? 'neutral';

export const posKey = ['ops', 'purchase-orders'] as const;

export interface PoFilter {
  search: string;
  status: string;
  page: number;
  pageSize: number;
  vendorId?: string;
  currency?: string;
}

export function usePurchaseOrders(q: PoFilter, enabled = true) {
  return useQuery<Paged<PurchaseOrderListItem>>({
    queryKey: [...posKey, 'list', q],
    enabled,
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) => {
      const p = new URLSearchParams();
      if (q.search.trim()) p.set('poNumber', q.search.trim());
      if (q.status !== 'All') p.set('commercialStatus', q.status);
      if (q.vendorId) p.set('vendorId', q.vendorId);
      if (q.currency) p.set('currency', q.currency);
      p.set('page', String(q.page));
      p.set('pageSize', String(q.pageSize));
      return api.get<Paged<PurchaseOrderListItem>>(`${POS}?${p.toString()}`, { signal });
    },
  });
}

/** GET anything under the purchase-order group (detail, its tabs, variances, invoice matching). */
export function usePoGet<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [...posKey, path],
    enabled,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const usePoWrite = () => useOpsWrite(posKey);
