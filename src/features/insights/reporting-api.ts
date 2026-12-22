import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiFile } from '@/shared/api/http';
import { formatDateTime } from '@/shared/utils/format';

/**
 * Enterprise reporting and management dashboards (FE-INT-07-C). Bound to AENIX 99ffc21 / contract
 * 1.0.0-p12-002: ReportingEndpoints.cs (/api/v1/reports, /api/v1/dashboards) and the reporting
 * automation group in AutomationEndpoints.cs (schedules, export jobs). DTO shapes from
 * ReportingDtosAndInterfaces.cs and AutomationModels.cs. Permission codes are UX only; the server
 * authorises every call (report permission + resource scope). Totals are always the server's.
 */
export const RPT = '/api/v1/reports';
export const DASH = '/api/v1/dashboards';

export const PERM = {
  catalogue: 'reports.catalogue.view',
  exceptions: 'reports.exceptions.view',
  export: 'reports.export',
  exportJobs: 'reports.export_jobs.create',
  schedulesView: 'reports.schedules.view',
  schedulesManage: 'reports.schedules.manage',
  executive: 'dashboards.executive.view',
} as const;

/** Module dashboards (DashboardAnalyticsService.GetModuleDashboardAsync); each needs `dashboards.<code>.view`. */
export const DASHBOARDS = [
  { code: 'executive', label: 'Executive' },
  { code: 'commercial', label: 'Commercial' },
  { code: 'operations', label: 'Operations' },
  { code: 'procurement', label: 'Procurement' },
  { code: 'fleet', label: 'Fleet' },
  { code: 'warehouse', label: 'Warehouse' },
  { code: 'billing', label: 'Billing' },
  { code: 'finance', label: 'Finance' },
] as const;
export const dashboardPermission = (code: string) => `dashboards.${code.trim().toLowerCase()}.view`;

/** Alternative export permissions per format (ReportExecutionAndDrillDownService.ExportReportAsync). */
export const EXPORT_ALT: Record<string, string> = {
  XLSX: 'documents.export.xlsx',
  CSV: 'documents.export.csv',
  PDF: 'documents.generate',
};
/** Formats the export endpoint accepts; JSON is the on-screen result. */
export const FILE_FORMATS = ['XLSX', 'CSV', 'PDF'] as const;

// ---------- DTOs (camelCase wire names) ----------
/** ReportFilterRequest — every field optional; page/pageSize default 1/50 on the server. */
export interface ReportFilter {
  divisionId?: string | null;
  branchId?: string | null;
  costCentreId?: string | null;
  customerId?: string | null;
  vendorId?: string | null;
  customerCategoryId?: string | null;
  serviceId?: string | null;
  serviceCategoryId?: string | null;
  projectId?: string | null;
  contractId?: string | null;
  salesOrderId?: string | null;
  jobId?: string | null;
  warehouseId?: string | null;
  productId?: string | null;
  vehicleId?: string | null;
  driverId?: string | null;
  employeeId?: string | null;
  financialYearId?: string | null;
  financialPeriodId?: string | null;
  currencyCode?: string | null;
  status?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  asOfDate?: string | null;
  comparisonFromDate?: string | null;
  comparisonToDate?: string | null;
  comparisonPreset?: string | null;
  groupBy?: string | null;
  page?: number;
  pageSize?: number;
  sortBy?: string | null;
  sortDirection?: string | null;
}

export interface AppliedFilterSummary {
  fromDate: string | null;
  toDate: string | null;
  asOfDate: string | null;
  comparisonFromDate: string | null;
  comparisonToDate: string | null;
  comparisonPreset: string | null;
  currencyCode: string | null;
  status: string | null;
  activeDimensions: Record<string, string>;
  effectiveScope: string;
}

export interface ReportCatalogueItem {
  reportCode: string;
  displayName: string;
  module: string;
  description: string;
  requiredPermission: string;
  secondaryPermission: string | null;
  resourceScope: string;
  supportedFilters: string[];
  dateSemantics: string;
  currencySemantics: string;
  availableDimensions: string[];
  supportedFormats: string[];
  supportsDrillDown: boolean;
  basis: string;
  isActive: boolean;
  isRestricted: boolean;
  restrictionReason: string | null;
  /** BE-075: typed filter descriptions; preferred over supportedFilters when present. */
  filterMetadata?: ReportFilterMetadata[] | null;
}

/** ReportFilterMetadataDto (BE-075). */
export interface ReportFilterMetadata {
  name: string;
  dataType: string;
  required?: boolean;
  lookupEndpoint?: string | null;
  enumValues?: string[] | null;
}

export interface KpiDefinition {
  kpiCode: string;
  name: string;
  category: string;
  description: string;
  businessPurpose: string;
  formula: string;
  sourceEntity: string;
  sourceStateEligibility: string;
  dateBasis: string;
  currencyBasis: string;
  includedTransactionTypes: string;
  excludedTransactionTypes: string;
  reversalTreatment: string;
  nullBehavior: string;
  zeroDenominatorBehavior: string;
  requiredPermission: string;
  drillDownReportCode: string | null;
  favorableDirection: string;
}

/** Decimals may arrive as JSON numbers or numeric strings. */
export type Dec = number | string | null;

export interface KpiCard {
  kpiCode: string;
  name: string;
  category: string;
  value: Dec;
  formattedValue: string;
  unit: string;
  currencyCode: string | null;
  availabilityStatus: string; // Available | Restricted | Unavailable | Empty
  comparisonValue: Dec;
  absoluteVariance: Dec;
  percentageVariance: Dec;
  direction: string | null; // Up | Down | Flat | Unavailable
  favorableDirection: string;
  drillDownAvailable: boolean;
  drillDownReportCode: string | null;
  drillDownRoute: string | null;
  reportingBasis: string;
  note?: string | null;
}

export interface ChartPoint {
  periodKey: string;
  label: string;
  value: Dec;
  comparisonValue: Dec;
  unit: string;
}
export interface ChartSeries {
  seriesId: string;
  title: string;
  unit: string;
  points: ChartPoint[];
}

export interface DashboardResponse {
  dashboardCode: string;
  dashboardName: string;
  fromDate: string;
  toDate: string;
  comparisonFromDate: string | null;
  comparisonToDate: string | null;
  reportingCurrency: string;
  generatedAtUtc: string;
  dataFreshness: string;
  appliedFilters: AppliedFilterSummary;
  kpis: KpiCard[];
  charts: ChartSeries[];
  restrictedSections: string[];
  reconciliationDifference?: Dec;
  reconciliationStatus?: string | null;
}

export interface ReportColumn {
  key: string;
  header: string;
  dataType: string; // Text | Number | Date
  alignment: string; // Left | Right
}
export type ReportRow = Record<string, unknown>;

export interface ReportExecution {
  reportCode: string;
  reportName: string;
  module: string;
  reportingBasis: string;
  appliedFilters: AppliedFilterSummary;
  columns: ReportColumn[];
  rows: ReportRow[];
  currencyTotals: Record<string, Dec> | null;
  grandTotals: Record<string, unknown> | null;
  comparisonTotals: Record<string, unknown> | null;
  totalCount: number;
  page: number;
  pageSize: number;
  reconciliationDifference: Dec;
  restrictedOrUnavailableFields: string[];
  generatedAtUtc: string;
  supportedExportFormats: string[];
}

export interface ReportDrillDown {
  kpiOrReportCode: string;
  appliedFilters: AppliedFilterSummary;
  drillDownRoute: string;
  expectedTotalBasis: string;
  expectedTotal: Dec;
  actualDrillDownTotal: Dec;
  columns: ReportColumn[];
  records: ReportRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  reconciliationDifference?: Dec;
  reconciliationStatus?: string | null;
}

export interface ManagementException {
  exceptionCode: string;
  category: string;
  severity: string; // Critical | High | Medium | Low | Warning | Informational
  title: string;
  description: string;
  sourceEntityType: string;
  sourceEntityId: string | null;
  sourceDocumentNumber: string | null;
  financialExposureAed: Dec;
  requiredPermission: string;
  actionRoute: string;
  detectedAtUtc: string;
}
export interface ManagementExceptions {
  generatedAtUtc: string;
  severityCounts: Record<string, number | string>;
  items: ManagementException[];
  restrictedCategories: string[];
}

export interface SavedReportFilter {
  id: string;
  reportCode: string;
  filterName: string;
  filterPayloadJson: string;
  isDefault: boolean;
  isFavorite: boolean;
  updatedAtUtc: string;
}

export interface DashboardPreference {
  dashboardCode: string;
  layoutConfigJson: string;
  preferredDateRangePreset: string;
  preferredComparisonPreset: string;
  updatedAtUtc: string;
  /** BE-014: true while the user has never saved a layout (the server's defaults are shown). */
  isDefault?: boolean;
}

/** BE-014: tell the user whether they see the standard layout or one they saved. */
export function preferenceState(p: DashboardPreference | null | undefined): string {
  if (!p) return 'You are using the standard layout.';
  if (p.isDefault !== false) return 'You are using the standard layout. Saving creates your own layout.';
  return `Your own layout, saved ${formatDateTime(p.updatedAtUtc)}.`;
}

/** ScheduledReportDefinition (AutomationModels.cs) — fields the screen uses. */
export interface ScheduledReport {
  id: string;
  reportCode: string;
  name: string;
  filtersJson: string;
  periodMode: string;
  outputFormat: string;
  scheduleType: string;
  scheduleExpression: string;
  timeZoneId: string;
  audienceType: string;
  status: string;
  lastError: string | null;
  nextExecutionUtc: string | null;
  lastExecutedAtUtc: string | null;
  createdAtUtc: string;
}
export interface ScheduledReportRun {
  id: string;
  scheduledReportId: string;
  periodFrom: string;
  periodTo: string;
  status: string;
  rowCount: number;
  fileName: string | null;
  contentType: string | null;
  failureReason: string | null;
  executedAtUtc: string;
}
export interface CreateScheduledReport {
  reportCode: string;
  name: string;
  filters: ReportFilter;
  periodMode: string;
  outputFormat: string;
  scheduleType: string;
  scheduleExpression: string;
  timeZoneId: string;
  audienceType: 'Internal';
}
/** JobWorkItem (AutomationModels.cs) — fields the screen shows. */
export interface QueuedJob {
  id: string;
  jobCode: string;
  status: string;
  availableAtUtc: string;
}

// ---------- requests ----------
const code = (c: string) => encodeURIComponent(c);

export const reportingApi = {
  catalogue: (signal?: AbortSignal) => api.get<ReportCatalogueItem[]>(`${RPT}/catalogue`, { signal }),
  kpis: (signal?: AbortSignal) => api.get<KpiDefinition[]>(`${RPT}/kpis`, { signal }),
  execute: (reportCode: string, filter: ReportFilter, signal?: AbortSignal) =>
    api.post<ReportExecution>(`${RPT}/${code(reportCode)}/execute`, filter, { signal }),
  drilldown: (reportCode: string, filter: ReportFilter, signal?: AbortSignal) =>
    api.post<ReportDrillDown>(`${RPT}/${code(reportCode)}/drilldown`, filter, { signal }),
  export: (reportCode: string, format: string, filter: ReportFilter) =>
    apiFile(`${RPT}/${code(reportCode)}/export`, { method: 'POST', query: { format }, body: filter }),
  queueExport: (reportCode: string, outputFormat: string, filters: ReportFilter) =>
    api.post<QueuedJob>(`${RPT}/export-jobs`, { reportCode, outputFormat, filters }),
  exceptions: (asOfDate: string | undefined, signal?: AbortSignal) =>
    api.get<ManagementExceptions>(`${RPT}/exceptions`, { query: { asOfDate }, signal }),
  savedFilters: (reportCode: string, signal?: AbortSignal) =>
    api.get<SavedReportFilter[]>(`${RPT}/saved-filters`, { query: { reportCode }, signal }),
  saveFilter: (body: {
    reportCode: string;
    filterName: string;
    filterPayloadJson: string;
    isDefault: boolean;
    isFavorite: boolean;
  }) => api.put<SavedReportFilter>(`${RPT}/saved-filters`, body),
  deleteFilter: (id: string) => api.delete<void>(`${RPT}/saved-filters/${code(id)}`),
  schedules: (signal?: AbortSignal) => api.get<ScheduledReport[]>(`${RPT}/schedules`, { signal }),
  createSchedule: (body: CreateScheduledReport) => api.post<ScheduledReport>(`${RPT}/schedules`, body),
  scheduleRuns: (id: string, signal?: AbortSignal) =>
    api.get<ScheduledReportRun[]>(`${RPT}/schedules/${code(id)}/runs`, { signal }),
  dashboard: (dashboardCode: string, filter: ReportFilter, signal?: AbortSignal) =>
    api.post<DashboardResponse>(
      dashboardCode.toLowerCase() === 'executive' ? `${DASH}/executive` : `${DASH}/${code(dashboardCode)}`,
      filter,
      { signal },
    ),
  /**
   * The saved preference, or the server's defaults ({} layout, CurrentMonth, PreviousPeriod) with 200 on a
   * first visit (handoff v1.7 §6.4, LIVE-027 / FE-04). No 404 is expected; if the request fails the
   * dashboard still opens with the defaults (DashboardPage treats an error as settled).
   */
  preference: (dashboardCode: string, signal?: AbortSignal) =>
    api.get<DashboardPreference>(`${DASH}/preferences/${code(dashboardCode)}`, { signal }),
  savePreference: (body: {
    dashboardCode: string;
    layoutConfigJson: string;
    preferredDateRangePreset: string;
    preferredComparisonPreset: string;
  }) => api.put<DashboardPreference>(`${DASH}/preferences`, body),
};

export const rptKey = ['reporting'] as const;

export function useCatalogue(enabled = true) {
  return useQuery({
    queryKey: [...rptKey, 'catalogue'],
    queryFn: ({ signal }) => reportingApi.catalogue(signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useKpis(enabled = true) {
  return useQuery({
    queryKey: [...rptKey, 'kpis'],
    queryFn: ({ signal }) => reportingApi.kpis(signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useSavedFilters(reportCode: string) {
  return useQuery({
    queryKey: [...rptKey, 'saved-filters', reportCode],
    queryFn: ({ signal }) => reportingApi.savedFilters(reportCode, signal),
    retry: false,
  });
}

export function useSchedules(enabled: boolean) {
  return useQuery({
    queryKey: [...rptKey, 'schedules'],
    queryFn: ({ signal }) => reportingApi.schedules(signal),
    enabled,
    retry: false,
  });
}

export function useScheduleRuns(id: string | undefined) {
  return useQuery({
    queryKey: [...rptKey, 'schedule-runs', id],
    queryFn: ({ signal }) => reportingApi.scheduleRuns(id!, signal),
    enabled: !!id,
    retry: false,
  });
}

export function useDashboard(dashboardCode: string, filter: ReportFilter, enabled = true) {
  return useQuery({
    queryKey: [...rptKey, 'dashboard', dashboardCode.toLowerCase(), filter],
    queryFn: ({ signal }) => reportingApi.dashboard(dashboardCode, filter, signal),
    enabled,
    retry: false,
  });
}

export function usePreference(dashboardCode: string, enabled = true) {
  return useQuery({
    queryKey: [...rptKey, 'preference', dashboardCode.toLowerCase()],
    queryFn: ({ signal }) => reportingApi.preference(dashboardCode.toUpperCase(), signal),
    enabled,
    retry: false,
  });
}

/** Writes that change a reporting list (saved filters, schedules, preferences) reload that list. */
export function useReportingWrite<V, R>(fn: (v: V) => Promise<R>, key: readonly unknown[]) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => qc.invalidateQueries({ queryKey: key }) });
}
