import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/http';

/**
 * M012 Customer category — first verified master slice (FE-INT-01).
 * Source (backend 9a39dbf): Aenix.Modules/Masters/Endpoints/ExtendedMasterEndpoints.cs
 *   GET  /api/v1/master/customer-categories            L322  master.reference.view   → PartyCategoryMaster[]
 *   POST /api/v1/master/customer-categories            L329  master.reference.manage → 201 PartyCategoryMaster
 *   GET  /api/v1/master/customer-categories/{id}       L979 (lifecycle helper)       → PartyCategoryMaster | 404
 *   POST /api/v1/master/customer-categories/{id}/deactivate L987                    → { id, status } | 409
 * Models: Masters/Domain/ExtendedMasterModels.cs L111 (PartyCategoryMaster),
 *         ExtendedMasterDtos.cs L27 (CreatePartyCategoryRequest), L87 (DeactivateMasterRequest).
 * No update or re-activate route exists for this master in source (recorded as API-GAP-003).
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
export const customerCategoryKeys = {
  all: ['master', 'customer-categories'] as const,
  detail: (id: string) => ['master', 'customer-categories', id] as const,
};

export function useCustomerCategories() {
  return useQuery({
    queryKey: customerCategoryKeys.all,
    queryFn: ({ signal }) => api.get<PartyCategoryMaster[]>(BASE, { signal }),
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

export function useDeactivateCustomerCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; concurrencyStamp: string; reason: string | null }) =>
      api.post<{ id: string; status: string }>(`${BASE}/${encodeURIComponent(v.id)}/deactivate`, {
        concurrencyStamp: v.concurrencyStamp,
        reason: v.reason,
      }),
    // Success or conflict: always re-read the server state.
    onSettled: () => qc.invalidateQueries({ queryKey: customerCategoryKeys.all }),
  });
}

/** Trim; empty optional strings become null (never invent values). */
export function toCreateRequest(form: {
  code: string;
  name: string;
  serviceClassification: string;
  defaultPaymentTermsId: string;
  postingProfileCode: string;
  documentPolicyCode: string;
}): CreatePartyCategoryRequest {
  const opt = (v: string) => (v.trim() ? v.trim() : null);
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    defaultPriceListId: null,
    serviceClassification: opt(form.serviceClassification),
    defaultPaymentTermsId: opt(form.defaultPaymentTermsId),
    postingProfileCode: opt(form.postingProfileCode),
    documentPolicyCode: opt(form.documentPolicyCode),
  };
}
