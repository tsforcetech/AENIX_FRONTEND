import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { Tone } from '@/shared/ui/Badge';

/**
 * Jobs (Work Order = Job) — FE-INT-03-A. Source (backend 6b001de):
 *   backend/src/Aenix.Modules/Jobs/Endpoints/JobEndpoints.cs (route group /api/v1/operations/jobs)
 *   backend/src/Aenix.Modules/Jobs/Application/DTOs/JobDtos.cs (response DTOs: the contract publishes
 *   request schemas only, so the view-models below are source-cited and provisional — API-ISS-008).
 * Permission checks are customer-scoped on the server; codes here only shape the UI.
 */
export const JOBS = '/api/v1/operations/jobs';
export const jobPath = (id: string, sub = '') => `${JOBS}/${encodeURIComponent(id)}${sub}`;

export type Row = Record<string, unknown>;

/** JobListItemDto (JobDtos.cs L20). */
export interface JobListItem {
  id: string;
  jobNumber: string;
  jobDate: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  sourceType: string;
  salesOrderNumber: string | null;
  contractNumber: string | null;
  primaryServiceName: string | null;
  serviceCategories: string[];
  plannedStartUtc: string | null;
  operationalStatus: string;
  billingStatus: string;
  completionProgressPercent: number | string;
}

/** JobServiceLineDto (JobDtos.cs L46) — fields used by the UI. */
export interface JobServiceLine extends Row {
  id: string;
  serviceId: string;
  serviceCode: string | null;
  serviceName: string | null;
  serviceCategory: string;
  description: string;
  orderedQuantity: number | string;
  completedQuantity: number | string;
  remainingQuantity: number | string;
  unitOfMeasure: string;
  currency: string;
  unitSellingPrice: number | string;
  commercialAmount: number | string;
  rateSourceType: string;
  estimatedCostAmount: number | string | null;
  executionMethodCode: string;
  operationalStatus: string;
  isAdditionalService: boolean;
  concurrencyStamp: string;
}

/** JobDto (JobDtos.cs L110). */
export interface Job extends Row {
  id: string;
  jobNumber: string;
  jobDate: string;
  customerId: string;
  customerCode: string | null;
  customerName: string | null;
  customerReference: string | null;
  sourceType: string;
  salesOrderNumber: string | null;
  contractNumber: string | null;
  projectCode: string | null;
  ownerUserId: string;
  assignedEmployeeIds: string[];
  currency: string;
  plannedStartUtc: string | null;
  plannedCompletionUtc: string | null;
  priority: string | null;
  executionMethodCode: string | null;
  operationalStatus: string;
  billingStatus: string;
  remarks: string | null;
  concurrencyStamp: string;
  services: JobServiceLine[];
}

/** JobOverviewDto (JobDtos.cs L285). */
export interface JobOverview {
  totalOrderedQuantity: number | string;
  totalCompletedQuantity: number | string;
  totalRemainingQuantity: number | string;
  completionProgressPercent: number | string;
  missingRequiredDocumentCount: number;
  activeVendorAssignmentCount: number;
  totalEstimatedCost: number | string | null;
  totalVerifiedActualCost: number | string | null;
  costVisible: boolean;
  nextRequiredActions: string[];
  openExceptions: string[];
}

export interface Paged<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/** JobStatuses.Operational (JobModels.cs L15). */
export const OPERATIONAL_STATUSES = [
  'Draft',
  'Confirmed',
  'Assigned',
  'InProgress',
  'PartiallyCompleted',
  'Completed',
  'Cancelled',
] as const;

export const statusLabel = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

export const statusTone = (s: string): Tone =>
  (({
    Draft: 'neutral',
    Confirmed: 'info',
    Assigned: 'info',
    InProgress: 'brand',
    PartiallyCompleted: 'warning',
    Completed: 'success',
    Cancelled: 'neutral',
    NotBilled: 'warning',
    PartiallyBilled: 'warning',
    Billed: 'success',
    Unavailable: 'neutral',
    Active: 'success',
    Replaced: 'neutral',
    Submitted: 'info',
    Approved: 'success',
    Rejected: 'danger',
    Activated: 'success',
    Verified: 'success',
    Unverified: 'warning',
    Pending: 'warning',
  })[s] as Tone) ?? 'neutral';

export const jobsKey = ['ops', 'jobs'] as const;

export function useJobs(q: { search: string; status: string; page: number; pageSize: number }) {
  return useQuery<Paged<JobListItem>>({
    queryKey: [...jobsKey, 'list', q],
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) => {
      const p = new URLSearchParams();
      if (q.search.trim()) p.set('search', q.search.trim());
      if (q.status !== 'All') p.set('operationalStatus', q.status);
      p.set('page', String(q.page));
      p.set('pageSize', String(q.pageSize));
      return api.get<Paged<JobListItem>>(`${JOBS}?${p.toString()}`, { signal });
    },
  });
}

/** GET helper for the job detail and its tabs; `enabled` lets tabs load lazily. */
export function useJobGet<T>(id: string, sub: string, enabled = true) {
  return useQuery({
    queryKey: [...jobsKey, id, sub],
    enabled,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(jobPath(id, sub), { signal }),
  });
}

/** Any job write. Every write reloads the job, because stamps change on each action. */
export function useJobWrite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { method: 'post' | 'put'; path: string; body: unknown }) =>
      v.method === 'post' ? api.post<Row>(v.path, v.body) : api.put<Row>(v.path, v.body),
    onSettled: () => qc.invalidateQueries({ queryKey: jobsKey }),
  });
}

/** One idempotency key per open form, so a retried submit never creates a duplicate. */
export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
