import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import type { Tone } from '@/shared/ui/Badge';
import { BUSINESS_LOCALE, formatDate } from '@/shared/utils/format';
import type { LookupSpec } from '@/features/master-data/registry';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';
import type { StructuredQuotation } from './proposal-api';

/**
 * Commercial (FE-INT-04-A): enquiry pipelines, enquiries and quotations. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Commercial/Endpoints/CommercialEndpoints.cs (CE),
 *   CommercialEnhancementsEndpoints.cs (CEE), ExtendedCommercialEndpoints.cs (XE);
 *   Application/DTOs/CommercialDtos.cs (CD), CommercialEnhancementsDtos.cs (CED); Domain/Models.cs (M).
 * OpenAPI publishes no response schemas for this group, so the shapes below are hand-typed from source
 * and provisional (API-ISS-008, API-ISS-016). Nothing in Commercial posts to the ledger or creates jobs.
 */
export const COM = '/api/v1/commercial';
export const comKey = ['commercial'] as const;
export const COM_PERM = (p: string) => `commercial.${p}`;

export const useComCan = () => {
  const { principal } = useSession();
  return (p: string) => hasPermission(principal, COM_PERM(p));
};

/** The all-zero id some commercial DTOs send for "none" (a prospect enquiry's customer). */
export const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

const cleanRow = (o: unknown): unknown => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  let out: Record<string, unknown> | undefined;
  for (const [k, v] of Object.entries(o)) {
    if (v === EMPTY_GUID && k.endsWith('Id')) (out ??= { ...(o as Record<string, unknown>) })[k] = null;
  }
  return out ?? o;
};

/**
 * Reads the all-zero id as "none" on a record, a list of records, or a page of records, so a prospect
 * enquiry is not taken for one with a customer (which led to refused stage moves and conversions).
 */
export function dropEmptyIds<T>(x: T): T {
  if (Array.isArray(x)) return x.map(cleanRow) as T;
  const row = cleanRow(x) as Record<string, unknown> | null;
  if (row && Array.isArray(row.items)) return { ...row, items: row.items.map(cleanRow) } as T;
  return row as T;
}

export function useComGet<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [...comKey, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => dropEmptyIds(await api.get<T>(path, { signal })),
  });
}

export const useComWrite = () => useOpsWrite(comKey);

export const withQuery = (path: string, q: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};

export const comPath = (kind: string, id: string, sub = '') =>
  `${COM}/${kind}/${encodeURIComponent(id)}${sub}`;

export interface Paged<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export const CUSTOMER: LookupSpec = { resource: 'customers', value: 'id' };
export const SERVICE: LookupSpec = { resource: 'services', value: 'id' };
export const CURRENCY: LookupSpec = { resource: 'currencies', value: 'isoCode' };
export const UOM: LookupSpec = { resource: 'uoms', value: 'code' };
export const SOURCE: LookupSpec = { resource: 'enquiry-sources', value: 'id' };
export const ENQ_TYPE: LookupSpec = { resource: 'enquiry-types', value: 'id' };
export const PIPELINE: LookupSpec = { resource: 'pipeline-lookup', value: 'id' };
export const ACTIVITY_TYPE: LookupSpec = { resource: 'activity-types', value: 'id' };
export const BRANCH: LookupSpec = { resource: 'branches', value: 'id' };
export const PACKAGE: LookupSpec = { resource: 'service-packages', value: 'id' };
export const LOST_REASON: LookupSpec = { resource: 'lost-enquiry-reasons', value: 'code' };

/** CommercialStatuses.Enquiry (M:7-13). */
export const ENQUIRY_STATUSES = ['Open', 'In_Progress', 'Quoted', 'Closed', 'Cancelled'] as const;
/** CommercialStatuses.Quotation (M:18-27). */
export const QUOTATION_STATUSES = [
  'Draft',
  'Submitted',
  'Approved',
  'Rejected',
  'Issued',
  'Accepted',
  'Superseded',
  'Cancelled',
] as const;
/** Rate sources accepted on a line (M:47-51; CS:102-111). Master sources need a rate card line. */
export const RATE_SOURCES = [
  'SellingNegotiated',
  'PriceList',
  'Manual',
  'Override',
  'UnpricedDraft',
] as const;
/** Pipeline stage types with server behaviour (CES:170, 300-316). */
export const STAGE_TYPES = ['Open', 'Won', 'Lost'] as const;

export const words = (s: unknown) =>
  String(s ?? '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');

export const money = (v: unknown, cur?: unknown) =>
  v == null || v === ''
    ? '—'
    : `${cur ? `${String(cur)} ` : ''}${Number(v).toLocaleString(BUSINESS_LOCALE, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

/** A calendar date from the API (YYYY-MM-DD) as people read it, e.g. "9 Dec 2026"; '—' when empty. */
export const day = (v: unknown) => (typeof v === 'string' && v ? formatDate(v.slice(0, 10)) : '—');
/** A from → to period; an open end reads "open-ended". */
export const span = (from: unknown, to: unknown) => `${day(from)} → ${to ? day(to) : 'open-ended'}`;

const TONES: Record<string, Tone> = {
  Open: 'info',
  In_Progress: 'info',
  Quoted: 'success',
  Closed: 'neutral',
  Cancelled: 'neutral',
  Draft: 'neutral',
  Submitted: 'info',
  Approved: 'success',
  Rejected: 'danger',
  Issued: 'info',
  Accepted: 'success',
  Superseded: 'neutral',
  Scheduled: 'warning',
  Completed: 'success',
  Won: 'success',
  Lost: 'danger',
  Active: 'success',
  On_Hold: 'warning',
  Suspended: 'warning',
  Expired: 'neutral',
  Terminated: 'danger',
  Verified: 'success',
  Required: 'warning',
  Planned: 'info',
};
export const comTone = (s: unknown): Tone => TONES[String(s)] ?? 'neutral';

/** EnquiryPipelineDto {pipeline, stages} (XM:185, XM:3-28). */
export interface Stage extends Row {
  id: string;
  pipelineId: string;
  stageCode: string;
  stageName: string;
  displayOrder: number;
  colour: string | null;
  probability: number;
  stageType: string;
  followUpDays: number | null;
  requiredFieldsJson: string | null;
  isActive: boolean;
}
export interface Pipeline {
  pipeline: {
    id: string;
    code: string;
    name: string;
    divisionId: string | null;
    isDefault: boolean;
    isActive: boolean;
    concurrencyStamp: string;
  };
  stages: Stage[];
}

/** EnquiryServiceRequirementDto (CD:31-46). */
export interface Requirement extends Row {
  id: string;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  requirementDescription: string | null;
  estimatedQuantity: number;
  unitOfMeasure: string;
  expectedDate: string | null;
}

/** EnhancedEnquiryDto (CED:47-86). */
export interface Enquiry extends Row {
  id: string;
  enquiryNumber: string;
  enquiryDate: string;
  customerId: string | null;
  customerCode: string | null;
  customerName: string | null;
  isProspect: boolean;
  prospectName: string | null;
  companyName: string | null;
  sourceId: string | null;
  enquiryTypeId: string | null;
  pipelineId: string | null;
  currentStageId: string | null;
  currentStageName: string | null;
  currentStageType: string | null;
  probability: number | null;
  nextAction: string | null;
  nextFollowUpDate: string | null;
  lostReasonCode: string | null;
  convertedQuotationId: string | null;
  contactPerson: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  subject: string;
  description: string | null;
  status: string;
  requiredByDate: string | null;
  assignedUserId: string | null;
  branchId: string | null;
  concurrencyStamp: string;
  requirements: Requirement[];
  hasPotentialCustomerDuplicate?: boolean;
  duplicateWarning?: string | null;
}

/** QuotationLineDto (CD:156-177). */
export interface QuoteLine extends Row {
  id: string;
  revisionNumber: number;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  currency: string;
  unitSellingPrice: number;
  lineAmount: number;
  rateSourceType: string;
  isUnpriced: boolean;
  rateCardId?: string | null;
  rateLineId?: string | null;
  rateVersion?: number | null;
  pricingOverrideAuditId?: string | null;
  remarks?: string | null;
  manualPriceReason?: string | null;
  // Dec-21 delta (openapi 5d7d4cf): discounts (BE-144/145/146), vendor and cost (BE-129/130/131), scope (BE-186).
  discountType?: string | null;
  discountValue?: number | null;
  discountPercent?: number | null;
  discountAmount?: number | null;
  lineGrossAmount?: number | null;
  lineNetAmount?: number | null;
  documentDiscountAllocation?: number | null;
  plannedVendorId?: string | null;
  plannedVendorName?: string | null;
  estimatedUnitCost?: number | null;
  estimatedTotalCost?: number | null;
  costCurrency?: string | null;
  costSourceType?: string | null;
  costRateCardId?: string | null;
  costRateLineId?: string | null;
  costRateVersion?: number | null;
  manualCostReason?: string | null;
  estimatedProfit?: number | null;
  estimatedProfitMarginPercent?: number | null;
  customerProjectId?: string | null;
  warehouseId?: string | null;
  /** BE-136 line charge metadata. */
  chargeKind?: string | null;
  rateDisplayText?: string | null;
  minimumCharge?: number | null;
  chargingPeriod?: string | null;
}

/** Totals, discount and cost fields shared by QuotationDto / SalesOrderDto / ContractDto (Dec-21 delta). */
export interface CommercialTotals {
  subTotal?: number | null;
  lineDiscountTotal?: number | null;
  documentDiscount?: number | null;
  documentDiscountType?: string | null;
  documentDiscountValue?: number | null;
  documentDiscountPercent?: number | null;
  netBeforeVat?: number | null;
  vatAmount?: number | null;
  grandTotal?: number | null;
  hasUnresolvedVat?: boolean | null;
  totalEstimatedCost?: number | null;
  estimatedProfit?: number | null;
  estimatedProfitMarginPercent?: number | null;
  /** false/null: the caller may not see cost; cost fields are null (masked), not zero (BE-131). */
  costVisible?: boolean | null;
  customerProjectId?: string | null;
  warehouseId?: string | null;
}

/** QuotationDto (CD:127-154; structured proposal fields COMMERCIAL-006). */
export interface Quotation extends Row, CommercialTotals, StructuredQuotation {
  id: string;
  quotationNumber: string;
  quotationDate: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  enquiryId: string | null;
  enquiryNumber: string | null;
  contactPerson: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  currency: string;
  validFrom: string;
  validUntil: string;
  paymentTermsDays: number;
  commercialTerms: string | null;
  remarks: string | null;
  currentRevisionNumber: number;
  status: string;
  subtotalAmount: number;
  concurrencyStamp: string;
  lines: QuoteLine[];
  contentFingerprint: string | null;
  createdAtUtc?: string;
}

/** SelectQuotationRateResponse (CD:319-330). */
export interface RatePick {
  isMatch: boolean;
  rateSourceType: string;
  rateCardId: string | null;
  rateLineId: string | null;
  rateVersion: number | null;
  unitRate: number | null;
  currency: string | null;
  unitOfMeasure: string | null;
  errorMessage: string | null;
  candidates: Row[] | null;
}

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
};
export const nul = (v: string | undefined | null) => {
  const t = (v ?? '').trim();
  return t ? t : null;
};

/** Said wherever a step needs a real customer and the enquiry is still a prospect. */
export const NEEDS_CUSTOMER =
  'This stage needs a customer. Click Edit, switch to “Existing customer” and choose one (create the customer first if needed).';

/** True when a pipeline stage lists CustomerId among its required fields (server: TransitionEnquiryStageAsync). */
export function stageNeedsCustomer(requiredFieldsJson: string | null | undefined): boolean {
  if (!requiredFieldsJson) return false;
  try {
    const f: unknown = JSON.parse(requiredFieldsJson);
    return Array.isArray(f) && f.some((x) => typeof x === 'string' && x.toLowerCase() === 'customerid');
  } catch {
    return false;
  }
}
