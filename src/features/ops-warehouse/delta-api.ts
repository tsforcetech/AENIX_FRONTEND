import type { Tone } from '@/shared/ui/Badge';
import type { Row } from '@/features/ops-shared/ops-ui';
import { WH, useWhGet } from './wh-api';

/**
 * DELTA-1221 warehouse operations (backend 5d7d4cf, contract openapi-v1.json):
 *   BE-047 verification events + discrepancy categories, BE-178 receiving exceptions and mappings,
 *   BE-179 monthly damage report, BE-182 stock reconciliation, BE-183 period stock statement,
 *   BE-185 multi-site storage calculation. Shapes are the contract schemas named on each type.
 */

/** DiscrepancyCategoryItemDto. */
export interface DiscrepancyCategory {
  code: string;
  direction: string;
  description: string;
}
/** DiscrepancyCategoriesResponse (GET /discrepancy-categories, needs grn_view). */
export interface DiscrepancyCategories {
  inboundCategories: DiscrepancyCategory[];
  outboundCategories: DiscrepancyCategory[];
}

export function useDiscrepancyCategories(enabled = true) {
  return useWhGet<DiscrepancyCategories>(`${WH}/discrepancy-categories`, enabled);
}

/** Category options for a picker: the server's description is the label, the code is sent. */
export const categoryOptions = (list: DiscrepancyCategory[] | undefined) =>
  (list ?? []).map((c) => ({ value: c.code, label: c.description || c.code }));

/** Plain label for a category code (falls back to spaced words, never the raw code alone). */
export function categoryLabel(list: DiscrepancyCategory[] | undefined, code: unknown): string {
  const c = (list ?? []).find((x) => x.code === code);
  return c?.description || String(code ?? '').replace(/([a-z])([A-Z])/g, '$1 $2') || '—';
}

/** Receiving exception types accepted by the server (WarehouseService.SecondSlice.cs ValidReceivingExceptionTypes). */
export const EXCEPTION_TYPES = [
  'DamagedPallet',
  'ExtraPalletHeightLimit',
  'SlavePallet',
  'Repalletization',
  'TiltedPallet',
  'DamagedUnits',
  'DamagedCartons',
  'ShrinkWrapping',
  'PalletizationNewPallet',
] as const;

export const EXCEPTION_LABEL: Record<string, string> = {
  DamagedPallet: 'Damaged pallet',
  ExtraPalletHeightLimit: 'Pallet over height limit',
  SlavePallet: 'Slave pallet',
  Repalletization: 'Re-palletisation',
  TiltedPallet: 'Tilted pallet',
  DamagedUnits: 'Damaged units',
  DamagedCartons: 'Damaged cartons',
  ShrinkWrapping: 'Shrink wrapping',
  PalletizationNewPallet: 'Palletisation on a new pallet',
};
export const exceptionLabel = (t: unknown) =>
  EXCEPTION_LABEL[String(t)] ?? String(t ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');

/** WarehouseReceivingExceptionRecord. */
export interface ReceivingException {
  id: string;
  grnId: string;
  grnLineId: string;
  customerId: string | null;
  warehouseId: string;
  exceptionType: string;
  quantity: number;
  uomCode: string;
  reason: string;
  attachmentId: string | null;
  serviceMappingId: string | null;
  mappedServiceId: string | null;
  linkedJobId: string | null;
  linkedJobServiceLineId: string | null;
  linkedBillableChargeId: string | null;
  billingEligibilityStatus: string;
  billingStatusDetail: string | null;
  unitRate: number | null;
  currencyCode: string | null;
  estimatedChargeAmount: number | null;
  clientEventKey: string | null;
  createdAtUtc: string;
}

/** Billing state of a receiving exception, in plain words (statuses from WarehouseService.SecondSlice.cs). */
export const BILLING_STATE: Record<string, { label: string; tone: Tone; help: string }> = {
  Pending: {
    label: 'Ready to bill',
    tone: 'info',
    help: 'A service and rate were found. Generate the charge.',
  },
  LinkedToJobService: {
    label: 'Charge created',
    tone: 'success',
    help: 'A job service line and billable charge exist.',
  },
  UnmappedService: {
    label: 'No service mapped',
    tone: 'warning',
    help: 'Map this exception type to a service in Warehouse → Setup.',
  },
  MissingRate: { label: 'No rate', tone: 'warning', help: 'The mapped service has no agreed rate.' },
  BlockedByPolicy: { label: 'Blocked', tone: 'danger', help: 'Billing policy does not allow a charge.' },
  NonBillable: { label: 'Not billable', tone: 'neutral', help: 'The mapping is set as not billable.' },
};
export const billingState = (s: unknown) =>
  BILLING_STATE[String(s)] ?? {
    label: String(s ?? '—').replace(/([a-z])([A-Z])/g, '$1 $2'),
    tone: 'neutral' as Tone,
    help: '',
  };

/** Whether "generate billable service" may be offered: only before a charge is linked and when not blocked. */
export const canGenerateCharge = (
  e: Pick<ReceivingException, 'billingEligibilityStatus' | 'linkedBillableChargeId'>,
) => !e.linkedBillableChargeId && !['LinkedToJobService', 'NonBillable'].includes(e.billingEligibilityStatus);

/** ReceivingExceptionServiceMapping. */
export interface ExceptionMapping {
  id: string;
  exceptionType: string;
  customerId: string | null;
  warehouseId: string | null;
  serviceId: string;
  uomCode: string | null;
  isBillableByDefault: boolean;
  isActive: boolean;
  concurrencyStamp: string;
}

/** MonthlyDamageReportDto. */
export interface DamageReport {
  year: number;
  month: number;
  summaryByType: {
    customerId: string;
    customerCode: string;
    customerName: string;
    warehouseId: string;
    warehouseName: string;
    exceptionType: string;
    occurrenceCount: number;
    totalAffectedQuantity: number;
    uomCode: string;
  }[];
  receiptDetails: {
    exceptionId: string;
    grnId: string;
    grnNumber: string;
    grnLineId: string;
    receiptDateUtc: string;
    customerId: string | null;
    warehouseId: string;
    exceptionType: string;
    quantity: number;
    uomCode: string;
    reason: string;
    attachmentId: string | null;
    billingEligibilityStatus: string;
    linkedJobServiceLineId: string | null;
  }[];
}

/** PeriodStockStatementRowDto. */
export interface PeriodRow {
  customerId: string;
  customerCode: string;
  customerName: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  customerSku: string;
  description: string;
  batchLot: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  conditionCode: string;
  baseUomCode: string;
  openingQuantity: number;
  receivedQuantity: number;
  releasedQuantity: number;
  transferNetQuantity: number;
  adjustmentNetQuantity: number;
  closingQuantity: number;
  closingDisplayQuantity: string;
  closingPalletEquivalent: number | null;
}

/**
 * Opening + received − released + transfers + adjustments = closing (handoff §2.5). The server reconciles
 * every row to the movements; this only flags a row that arrives out of balance, it never corrects one.
 */
export function periodRowBalanced(r: PeriodRow, tolerance = 1e-6): boolean {
  const n = (v: unknown) => Number(v ?? 0);
  const expected =
    n(r.openingQuantity) +
    n(r.receivedQuantity) -
    n(r.releasedQuantity) +
    n(r.transferNetQuantity) +
    n(r.adjustmentNetQuantity);
  return Math.abs(expected - n(r.closingQuantity)) <= tolerance;
}

/** The portal and some builds return one row where the contract says a list; always work with a list. */
export const asList = <T>(v: T | T[] | null | undefined): T[] => (Array.isArray(v) ? v : v ? [v] : []);

/** StockReconciliationRun. */
export interface ReconRun {
  id: string;
  reconciliationNumber: string;
  partyType: string;
  partyId: string | null;
  customerId: string;
  warehouseId: string;
  importBatchId: string | null;
  secondaryImportBatchId: string | null;
  sourceFileName: string | null;
  snapshotAsOfUtc: string;
  status: string;
  matchedCount: number;
  shortageCount: number;
  excessCount: number;
  statusMismatchCount: number;
  missingInternalCount: number;
  missingExternalCount: number;
  linkedStockCountId: string | null;
  createdAtUtc: string;
}
export interface ReconDetail {
  header: ReconRun;
  lines: Row[];
}

/** The six classifications of a reconciliation line (handoff §1 BE-182). */
export const CLASSIFICATIONS: Record<string, { label: string; tone: Tone }> = {
  Matched: { label: 'Matched', tone: 'success' },
  Shortage: { label: 'Short', tone: 'danger' },
  Excess: { label: 'Excess', tone: 'warning' },
  StatusMismatch: { label: 'Condition differs', tone: 'warning' },
  MissingInInternalStock: { label: 'Not in our stock', tone: 'danger' },
  MissingInExternalStatement: { label: 'Not on their statement', tone: 'warning' },
};
export const classification = (c: unknown) =>
  CLASSIFICATIONS[String(c)] ?? { label: String(c ?? '—'), tone: 'neutral' as Tone };

export const PARTY_LABEL: Record<string, string> = {
  Vendor: 'Vendor statement',
  Customer: 'Customer statement',
  ThreeWay: 'Three-way comparison',
};
export const partyLabel = (p: unknown) => PARTY_LABEL[String(p)] ?? String(p ?? '—');

/** Counts of lines that need attention (everything except Matched). */
export const reconIssues = (r: ReconRun) =>
  Number(r.shortageCount ?? 0) +
  Number(r.excessCount ?? 0) +
  Number(r.statusMismatchCount ?? 0) +
  Number(r.missingInternalCount ?? 0) +
  Number(r.missingExternalCount ?? 0);

/** Import document types used by warehouse operations (BE-182, BE-185) through the shared import centre. */
export const STATEMENT_IMPORT_TYPES = [
  'VendorStockStatement',
  'CustomerStockStatement',
  'VendorDailyPalletStatement',
] as const;

// ---------------------------------------------------------------- BE-185 multi-site storage

export const MEASUREMENT_SOURCES = [
  'ActualPalletPosition',
  'EquivalentPallet',
  'VendorDailyPalletStatement',
] as const;
export const MEASUREMENT_LABEL: Record<string, string> = {
  ActualPalletPosition: 'Occupied pallet positions',
  EquivalentPallet: 'Equivalent pallets (from units)',
  VendorDailyPalletStatement: "Vendor's daily pallet statement",
};
export const PRESENTATION_MODES = ['SeparatePerSite', 'ConsolidatedWithBreakdown'] as const;
export const PRESENTATION_LABEL: Record<string, string> = {
  SeparatePerSite: 'One charge per warehouse',
  ConsolidatedWithBreakdown: 'One charge with a per-warehouse breakdown',
};

export interface SiteInput {
  warehouseId: string;
  measurementSource: string;
}

export interface MultiSiteInput {
  customerId: string;
  customerProjectId: string;
  periodStart: string;
  periodEnd: string;
  direction: string;
  taxProfileId: string;
  presentationMode: string;
  sites: SiteInput[];
}

/** Problems that stop a multi-site request being sent; empty = ready. */
export function multiSiteProblems(f: MultiSiteInput): string[] {
  const out: string[] = [];
  if (!f.customerId) out.push('Choose the customer.');
  if (!f.customerProjectId) out.push('Choose the customer project.');
  if (!f.periodStart || !f.periodEnd) out.push('Enter the period.');
  else if (f.periodEnd < f.periodStart) out.push('The period ends before it starts.');
  if (!f.taxProfileId) out.push('Choose the VAT rate. VAT is never assumed to be zero.');
  const sites = f.sites.filter((s) => s.warehouseId);
  if (!sites.length) out.push('Add at least one warehouse.');
  const ids = sites.map((s) => s.warehouseId);
  if (new Set(ids).size !== ids.length) out.push('Each warehouse can appear only once.');
  if (sites.some((s) => !s.measurementSource)) out.push('Choose how each warehouse is measured.');
  return out;
}

/** CalculateMultiSiteStorageBillingRequest. `persistRun: false` is a preview that saves nothing. */
export function multiSiteBody(f: MultiSiteInput, persistRun: boolean) {
  return {
    customerId: f.customerId,
    customerProjectId: f.customerProjectId,
    periodStart: f.periodStart,
    periodEnd: f.periodEnd,
    direction: f.direction,
    taxProfileId: f.taxProfileId || null,
    presentationMode: f.presentationMode,
    contractId: null,
    serviceId: null,
    persistRun,
    overrideApproved: false,
    overrideReason: null,
    overrideEvidenceReference: null,
    sites: f.sites
      .filter((s) => s.warehouseId)
      .map((s) => ({ warehouseId: s.warehouseId, measurementSource: s.measurementSource })),
  };
}

/** StorageCalculationDetailDto (preview and readback). */
export interface StorageCalc {
  run: Row & {
    id?: string;
    status?: string;
    readinessStatus?: string;
    calculationFingerprint?: string;
    concurrencyStamp?: string;
  };
  segments: Row[];
  warnings: string[];
  unresolvedPolicies: string[];
  dailyDetails?: Row[] | null;
  siteSummaries?: Row[] | null;
}

/** Sum of the per-site amounts, to show that the site breakdown reconciles to the run total. */
export function siteTotals(sites: Row[] | null | undefined) {
  const n = (v: unknown) => Number(v ?? 0);
  const round = (v: number) => Math.round(v * 100) / 100;
  const s = sites ?? [];
  return {
    net: round(s.reduce((a, x) => a + n(x.netAmount), 0)),
    vat: round(s.reduce((a, x) => a + n(x.vatAmount), 0)),
    gross: round(s.reduce((a, x) => a + n(x.grossAmount), 0)),
  };
}
