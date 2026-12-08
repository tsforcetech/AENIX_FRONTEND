import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/http';

/**
 * M012 Customer category — full lifecycle (FE-INT-01, completed in FE-INT-01-A).
 * Source (backend b6f2299 / deployed 9590448): Aenix.Modules/Masters/Endpoints/ExtendedMasterEndpoints.cs
 *   GET  /api/v1/master/customer-categories?isActive=   L322  master.reference.view   → PartyCategoryMaster[]
 *   POST /api/v1/master/customer-categories             L335  master.reference.manage → 201 PartyCategoryMaster | 409 duplicate
 *   PUT  /api/v1/master/customer-categories/{id}        L354  master.reference.manage → 200 PartyCategoryMaster | 404 | 409
 *   POST /api/v1/master/customer-categories/{id}/activate L397                       → { id, status:"Active" } | 409
 *   GET  /api/v1/master/customer-categories/{id}        L995 (lifecycle helper)       → PartyCategoryMaster | 404
 *   POST /api/v1/master/customer-categories/{id}/deactivate (lifecycle helper)       → { id, status } | 409
 * DTOs: Masters/Domain/ExtendedMasterDtos.cs L27 CreatePartyCategoryRequest, L28 UpdatePartyCategoryRequest,
 *       L88 DeactivateMasterRequest (also the activate body).
 * The server ignores serviceClassification for customer categories on create and update (vendor-category
 * field); the SPA sends null on create and the existing value on update. The update overwrites
 * defaultPriceListId, so the existing value is always sent back (there is no price-list lookup yet).
 * Company context is resolved by the server (default active company); the SPA sends none.
 */
export interface PartyCategoryMaster {
  id: string;
  companyId: string;
  code: string;
  name: string;
  defaultPriceListId: string | null;
  serviceClassification: string | null;
  defaultPaymentTermsId: string | null;
  postingProfileCode: string | null;
  documentPolicyCode: string | null;
  isActive: boolean;
  concurrencyStamp: string;
}

export interface UpdatePartyCategoryRequest {
  name: string;
  defaultPriceListId: string | null;
  serviceClassification: string | null;
  defaultPaymentTermsId: string | null;
  postingProfileCode: string | null;
  documentPolicyCode: string | null;
  concurrencyStamp: string;
}

export interface CreatePartyCategoryRequest {
  code: string;
  name: string;
  defaultPriceListId: string | null;
  serviceClassification: string | null;
  defaultPaymentTermsId: string | null;
  postingProfileCode: string | null;
  documentPolicyCode: string | null;
}

/** PaymentTermsMaster (Commercial/Domain/ExtendedCommercialModels.cs L113) — lookup fields used here. */
export interface PaymentTermsMaster {
  id: string;
  code: string;
  name: string;
  creditDays: number;
  isActive: boolean;
}

const BASE = '/api/v1/master/customer-categories';
export type ActiveFilter = 'active' | 'inactive' | 'all';
export const customerCategoryKeys = {
  all: ['master', 'customer-categories'] as const,
  list: (filter: ActiveFilter) => ['master', 'customer-categories', 'list', filter] as const,
};

/** Server-side filter: `isActive=true|false`; omitted for "all". */
export function customerCategoriesPath(filter: ActiveFilter): string {
  return filter === 'all' ? BASE : `${BASE}?isActive=${filter === 'active' ? 'true' : 'false'}`;
}

export function useCustomerCategories(filter: ActiveFilter = 'all') {
  return useQuery({
    queryKey: customerCategoryKeys.list(filter),
    queryFn: ({ signal }) => api.get<PartyCategoryMaster[]>(customerCategoriesPath(filter), { signal }),
  });
}

/** Lookup: GET /api/v1/commercial/payment-terms (commercial.config.view). Optional — 403 hides the field. */
export function usePaymentTermsLookup(enabled: boolean) {
  return useQuery({
    queryKey: ['commercial', 'payment-terms', 'lookup'],
    queryFn: ({ signal }) => api.get<PaymentTermsMaster[]>('/api/v1/commercial/payment-terms', { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useCreateCustomerCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreatePartyCategoryRequest) => api.post<PartyCategoryMaster>(BASE, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: customerCategoryKeys.all }),
  });
}

export function useUpdateCustomerCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: UpdatePartyCategoryRequest }) =>
      api.put<PartyCategoryMaster>(`${BASE}/${encodeURIComponent(v.id)}`, v.body),
    // Success or conflict: always re-read the server state (409 needs the fresh stamp).
    onSettled: () => qc.invalidateQueries({ queryKey: customerCategoryKeys.all }),
  });
}

function useLifecycle(action: 'activate' | 'deactivate') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; concurrencyStamp: string; reason: string | null }) =>
      api.post<{ id: string; status: string }>(`${BASE}/${encodeURIComponent(v.id)}/${action}`, {
        concurrencyStamp: v.concurrencyStamp,
        reason: v.reason,
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: customerCategoryKeys.all }),
  });
}

export const useDeactivateCustomerCategory = () => useLifecycle('deactivate');
export const useActivateCustomerCategory = () => useLifecycle('activate');

export interface CategoryForm {
  code: string;
  name: string;
  defaultPaymentTermsId: string;
  postingProfileCode: string;
  documentPolicyCode: string;
}

const opt = (v: string) => (v.trim() ? v.trim() : null);

/** Trim; empty optional strings become null (never invent values). */
export function toCreateRequest(form: CategoryForm): CreatePartyCategoryRequest {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    defaultPriceListId: null,
    serviceClassification: null,
    defaultPaymentTermsId: opt(form.defaultPaymentTermsId),
    postingProfileCode: opt(form.postingProfileCode),
    documentPolicyCode: opt(form.documentPolicyCode),
  };
}

/** Editable fields from the form; fields the screen does not edit keep the server's current value. */
export function toUpdateRequest(row: PartyCategoryMaster, form: CategoryForm): UpdatePartyCategoryRequest {
  return {
    name: form.name.trim(),
    defaultPriceListId: row.defaultPriceListId,
    serviceClassification: row.serviceClassification,
    defaultPaymentTermsId: opt(form.defaultPaymentTermsId),
    postingProfileCode: opt(form.postingProfileCode),
    documentPolicyCode: opt(form.documentPolicyCode),
    concurrencyStamp: row.concurrencyStamp,
  };
}

export function formFromRow(row: PartyCategoryMaster): CategoryForm {
  return {
    code: row.code,
    name: row.name,
    defaultPaymentTermsId: row.defaultPaymentTermsId ?? '',
    postingProfileCode: row.postingProfileCode ?? '',
    documentPolicyCode: row.documentPolicyCode ?? '',
  };
}
