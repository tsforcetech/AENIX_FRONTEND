import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { Tone } from '@/shared/ui/Badge';
import { BUSINESS_LOCALE, formatDate } from '@/shared/utils/format';
import { useOpsWrite, type Row } from '@/features/ops-shared/ops-ui';

/**
 * Rate cards and price lists (M031, M032), rate lookup (D8) and override requests (D9) — FE-INT-02-B
 * pricing. Source (backend 6b001de): backend/src/Aenix.Modules/Pricing/Endpoints/PricingEndpoints.cs,
 * Application/DTOs/PricingDtos.cs, Application/PricingService.cs, Infrastructure/PricingRepository.cs.
 * Master/reference data only: nothing here posts to the ledger (FIN-001). There is no approval flow;
 * an override is only recorded as "Requested". Multiple matching rates are never auto-resolved (RATE-001).
 */
export const PRICING = '/api/v1/pricing';
export const pricingKey = ['pricing'] as const;

export type CardKind = 'selling' | 'buying' | 'price-lists';

export interface KindDef {
  kind: CardKind;
  title: string;
  one: string;
  path: string;
  view: string;
  manage: string;
  party: 'customer' | 'vendor' | null;
  create: string;
  update: string;
  line: string;
  deactivated: string;
}

export const KINDS: Record<CardKind, KindDef> = {
  selling: {
    kind: 'selling',
    title: 'Selling rate cards',
    one: 'Selling rate card',
    path: `${PRICING}/selling-rate-cards`,
    view: 'pricing.selling_rate.view',
    manage: 'pricing.selling_rate.manage',
    party: 'customer',
    create: 'CreateSellingRateCardRequest',
    update: 'UpdateSellingRateCardRequest',
    line: 'CreateSellingRateLineRequest',
    deactivated: 'Selling rate card deactivated',
  },
  buying: {
    kind: 'buying',
    title: 'Buying rate cards',
    one: 'Buying rate card',
    path: `${PRICING}/buying-rate-cards`,
    view: 'pricing.buying_rate.view',
    manage: 'pricing.buying_rate.manage',
    party: 'vendor',
    create: 'CreateBuyingRateCardRequest',
    update: 'UpdateBuyingRateCardRequest',
    line: 'CreateBuyingRateLineRequest',
    deactivated: 'Buying rate card deactivated',
  },
  'price-lists': {
    kind: 'price-lists',
    title: 'Price lists',
    one: 'Price list',
    path: `${PRICING}/price-lists`,
    view: 'pricing.price_list.view',
    manage: 'pricing.price_list.manage',
    party: null,
    create: 'CreatePriceListRequest',
    update: 'UpdatePriceListRequest',
    line: 'CreatePriceListLineRequest',
    deactivated: 'Price list deactivated',
  },
};

export const isKind = (k: unknown): k is CardKind => typeof k === 'string' && k in KINDS;

/** RateCardStatus (Domain/Models.cs L3–L14). */
export const CARD_STATUSES = ['Draft', 'Active', 'Inactive', 'Superseded'] as const;

/** BuyingRateCardDto / SellingRateCardDto / PriceListDto (PricingDtos.cs L3–L192), common fields. */
export interface Card extends Row {
  id: string;
  code: string;
  name: string;
  description: string | null;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  version: number;
  concurrencyStamp: string;
  customerId?: string;
  customerCode?: string;
  customerName?: string;
  vendorId?: string;
  vendorCode?: string;
  vendorName?: string;
  lines: Row[];
  assignedCustomerIds?: string[] | null;
  updatedAtUtc?: string | null;
}

export interface CardPage {
  items: Card[];
  totalCount: number;
}

/** RateLookupResultDto (PricingDtos.cs L287–L290). */
export interface LookupResult {
  matchStatus: 'ExactMatch' | 'MultipleMatches' | 'NoMatch' | string;
  candidates: Row[];
  notes: string | null;
}

export const DIMENSIONS = [
  'transportMode',
  'originLocation',
  'destinationLocation',
  'equipmentType',
  'vehicleType',
  'cargoCategory',
  'storageChargingUnit',
] as const;

export const words = (s: unknown) => String(s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');
/** "1 Dec 2026 → open-ended": calendar dates in the business format, never raw ISO strings. */
export const period = (from: unknown, to: unknown) =>
  `${from ? formatDate(String(from)) : '—'} → ${to ? formatDate(String(to)) : 'open-ended'}`;

export const rate = (v: unknown, cur?: unknown) =>
  v == null || v === ''
    ? '—'
    : `${cur ? `${String(cur)} ` : ''}${Number(v).toLocaleString(BUSINESS_LOCALE, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      })}`;

const TONES: Record<string, Tone> = {
  Active: 'success',
  Draft: 'neutral',
  Inactive: 'neutral',
  Superseded: 'neutral',
  ExactMatch: 'success',
  MultipleMatches: 'warning',
  NoMatch: 'danger',
  Requested: 'info',
};
export const pricingTone = (s: unknown): Tone => TONES[String(s)] ?? 'neutral';

export function usePricingGet<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [...pricingKey, path],
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export const usePricingWrite = () => useOpsWrite(pricingKey);

export const withQuery = (path: string, q: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
};
