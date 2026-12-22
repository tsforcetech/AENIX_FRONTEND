import type { LookupSpec } from '@/features/master-data/registry';
import type { Row } from '@/features/ops-shared/ops-ui';
import { COM, type CommercialTotals } from './commercial-api';

/**
 * Contracts (OP004) and customer projects (OP005) — CommercialEndpoints.cs (CE:1054-1500),
 * CommercialEnhancementsEndpoints.cs (CEE:207-623), CommercialService.cs (CS), CommercialEnhancementsService.cs
 * (CES), CommercialDtos.cs (CD:336-492), CommercialEnhancementsDtos.cs (CED:214-491), Models.cs (M).
 * Shapes hand-typed from source (API-ISS-016). Project cost and margin are masked by the server without
 * commercial.project.cost_view; nothing here posts to the ledger.
 */
export const CONTRACTS = `${COM}/contracts`;
export const PROJECTS = `${COM}/projects`;

/** CommercialStatuses.Contract (M:32-42). */
export const CONTRACT_STATUSES = [
  'Draft',
  'Submitted',
  'Active',
  'On_Hold',
  'Suspended',
  'Expired',
  'Terminated',
  'Cancelled',
  'Superseded',
] as const;

/**
 * POST /contracts/{id}/status has no from→to matrix on the server (CR:2076-2186, API-ISS-016 item 5); the UI
 * offers only the moves that make business sense. Permission depends on the target (CE:1399-1404).
 */
export const CONTRACT_MOVES: Record<string, string[]> = {
  Draft: ['Active', 'Cancelled'],
  Submitted: ['Active', 'Cancelled'],
  Active: ['On_Hold', 'Suspended', 'Terminated'],
  On_Hold: ['Active', 'Terminated'],
  Suspended: ['Active', 'Terminated'],
};
export const contractMovePerm = (target: string) =>
  target === 'Active'
    ? 'contract.activate'
    : target === 'Terminated'
      ? 'contract.terminate'
      : 'contract.manage';

/** Project status machine (CES:2936-2983); `Closed` is refused until Jobs and Billing can verify. */
export const PROJECT_STATUSES = ['Draft', 'Active', 'On_Hold', 'Completed', 'Cancelled', 'Closed'] as const;
export const PROJECT_MOVES: Record<string, string[]> = {
  Draft: ['Active', 'Cancelled'],
  Active: ['On_Hold', 'Completed', 'Cancelled'],
  On_Hold: ['Active', 'Cancelled'],
};

/** Renewal types: only `Extension` has server behaviour (no gap allowed); the entity default is `Renewal` (M:416). */
export const RENEWAL_TYPES = ['Renewal', 'Extension'] as const;

export const CONTRACT_TYPE: LookupSpec = { resource: 'contract-types', value: 'id' };
export const AMENDMENT_TYPE: LookupSpec = { resource: 'contract-amendment-types', value: 'id' };
export const COMMERCIAL_TERMS: LookupSpec = { resource: 'commercial-terms', value: 'id' };
export const PAYMENT_TERMS: LookupSpec = { resource: 'payment-terms', value: 'id' };
export const BILLING_PROFILE: LookupSpec = { resource: 'billing-profiles', value: 'id' };
export const DOCUMENT_TYPE: LookupSpec = { resource: 'document-types', value: 'id' };
export const PROJECT_TYPE: LookupSpec = { resource: 'project-types', value: 'id' };
export const DIVISION: LookupSpec = { resource: 'divisions', value: 'id' };
export const EMPLOYEE: LookupSpec = { resource: 'employees', value: 'id' };

/** ContractLineDto (CD:369-386). */
export interface ContractLine extends Row {
  id: string;
  versionNumber: number;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  description: string;
  unitOfMeasure: string;
  currency: string;
  agreedUnitSellingPrice: number;
  estimatedQuantity: number | null;
  sourceRateType: string | null;
  remarks: string | null;
  // Dec-21 delta: carried-forward discount (BE-147), planned vendor / cost (BE-129–131).
  discountType?: string | null;
  discountValue?: number | null;
  discountPercent?: number | null;
  discountAmount?: number | null;
  plannedVendorId?: string | null;
  plannedVendorName?: string | null;
  estimatedTotalCost?: number | null;
}

/** ContractDto (CD:336-367). */
export interface Contract extends Row, CommercialTotals {
  id: string;
  contractNumber: string;
  contractName: string;
  contractDescription: string | null;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  sourceQuotationId: string | null;
  sourceQuotationNumber: string | null;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string;
  paymentTermsDays: number | null;
  commercialTerms: string | null;
  remarks: string | null;
  currentVersionNumber: number;
  status: string;
  fuelSurchargePct: number | null;
  minimumMonthlyStorage: number | null;
  storageFreeDays: number | null;
  concurrencyStamp: string;
  lines: ContractLine[];
}

/** CustomerProjectDto (CED:452-479). */
export interface Project extends Row {
  id: string;
  projectCode: string;
  projectName: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  contractId: string | null;
  contractNumber: string | null;
  startDate: string;
  endDate: string | null;
  currency: string;
  estimatedRevenue: number | null;
  estimatedCost: number | null;
  estimatedMargin: number | null;
  status: string;
  concurrencyStamp: string;
}

/** CustomerProjectOverviewDto (CED:481-491). */
export interface ProjectOverview {
  project: Project;
  milestones: Row[];
  statusHistory: Row[];
  availabilityNote: string | null;
  linkedJobCount: number;
  completedJobCount: number;
}
