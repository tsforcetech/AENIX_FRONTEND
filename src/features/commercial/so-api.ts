import type { Row } from '@/features/ops-shared/ops-ui';
import { COM, type CommercialTotals } from './commercial-api';

/**
 * Sales orders (OP006) — SalesOrderEndpoints.cs (SOE), SalesOrderService.cs (SOS), SalesOrderDtos.cs (SOD),
 * SalesOrderModels.cs (SOM). Confirming an order does not create jobs; billing amounts stay unavailable
 * until FIN-001 (SOS:1946-1956). Shapes hand-typed from source (API-ISS-016).
 */
export const SO = `${COM}/sales-orders`;

/** SOM:3-50. */
export const SO_STATUSES = ['Draft', 'Confirmed', 'Cancelled'] as const;
export const EXECUTION_STATUSES = [
  'Unavailable',
  'NotStarted',
  'InProgress',
  'Completed',
  'Cancelled',
] as const;
export const BILLING_STATUSES = ['Unavailable', 'NotBilled', 'PartiallyBilled', 'Billed'] as const;
export const SOURCE_TYPES = ['Direct', 'Quotation', 'Contract'] as const;
export const SERVICE_CATEGORIES = ['Transport', 'Warehouse', 'DirectService'] as const;
export const AMENDMENT_TYPES = [
  'RateChange',
  'QuantityChange',
  'CancelRemainder',
  'AddService',
  'TermsChange',
] as const;

/** SalesOrderListItemDto (SOD:18-41). */
export interface SoListItem extends Row {
  id: string;
  orderNumber: string;
  orderDate: string;
  customerName: string | null;
  customerCode: string | null;
  sourceType: string;
  quotationNumber: string | null;
  contractNumber: string | null;
  serviceCategories: string[];
  commercialStatus: string;
  executionStatus: string;
  billingStatus: string;
  currency: string;
  commercialAmount: number;
}

/** SalesOrderLineDto (SOD:43-91), fields the screens use. */
export interface SoLine extends Row {
  id: string;
  versionNumber: number;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  serviceCategory: string;
  description: string;
  orderedQuantity: number;
  cancelledQuantity: number;
  remainingQuantity: number;
  allocatedQuantity: number | null;
  completedQuantity: number | null;
  unitOfMeasure: string;
  currency: string;
  unitSellingPrice: number;
  commercialAmount: number;
  rateSourceType: string;
  sourceQuotationLineId: string | null;
  sourceContractLineId: string | null;
  isUnpriced: boolean;
  // Dec-21 delta: carried-forward discount (BE-147), planned vendor / cost (BE-129–131).
  discountType?: string | null;
  discountValue?: number | null;
  discountPercent?: number | null;
  discountAmount?: number | null;
  lineGrossAmount?: number | null;
  lineNetAmount?: number | null;
  plannedVendorId?: string | null;
  plannedVendorName?: string | null;
  estimatedTotalCost?: number | null;
  estimatedProfit?: number | null;
  estimatedProfitMarginPercent?: number | null;
}

/** SalesOrderDto (SOD:93-148), fields the screens use. */
export interface SalesOrder extends Row, CommercialTotals {
  id: string;
  orderNumber: string;
  orderDate: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  customerPoRef: string | null;
  customerExternalRef: string | null;
  sourceType: string;
  quotationId: string | null;
  quotationNumber: string | null;
  contractId: string | null;
  contractNumber: string | null;
  projectId: string | null;
  projectCode: string | null;
  currency: string;
  expectedServiceDate: string | null;
  transportMode: string | null;
  originLocation: string | null;
  destinationLocation: string | null;
  subtotalAmount: number;
  commercialStatus: string;
  executionStatus: string;
  billingStatus: string;
  currentVersionNumber: number;
  confirmedAtUtc: string | null;
  cancelledAtUtc: string | null;
  cancellationReason: string | null;
  notes: string | null;
  concurrencyStamp: string;
  lines: SoLine[];
}
