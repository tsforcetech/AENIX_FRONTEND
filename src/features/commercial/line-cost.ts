import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';

/**
 * Estimated cost and margin while quoting (owner meeting 2026-12-17). INTERNAL VIEW ONLY: nothing here is
 * sent to the server or printed. Quotation, sales-order and contract lines carry no cost field in the
 * contract (AddQuotationLineRequest / SalesOrderLineDto have only unitSellingPrice), so the estimate is read
 * from what the API already publishes:
 *   1. GET /api/v1/pricing/buying-rate-cards (+ /{id} for lines)  pricing.buying_rate.view — the lowest active
 *      vendor rate for the same service, unit and currency, effective on the document date;
 *   2. else ServiceDto.standardCost (GET /api/v1/master/services) when its currencyCode is the document's.
 * Shown only to users who may view buying rates. Saving the quoted cost needs backend fields (handoff BE-129).
 */
export const COST_PERMISSION = 'pricing.buying_rate.view';

export interface VendorCostLine {
  serviceId: string;
  uom: string;
  unitRate: number;
  currency: string;
  vendorName: string;
  from: string;
  to: string | null;
}
export interface ServiceCost {
  standardCost: number | null;
  currency: string | null;
}
export interface CostBasis {
  vendorLines: VendorCostLine[];
  services: Map<string, ServiceCost>;
}
export interface CostEstimate {
  unitCost: number;
  source: 'vendor' | 'standard';
  /** Vendor whose rate gives the cost (vendor source only). */
  vendorName?: string;
  /** Where the figure came from, for the tooltip/line hint. */
  label: string;
}

const same = (a?: string | null, b?: string | null) =>
  (a ?? '').trim().toUpperCase() === (b ?? '').trim().toUpperCase();
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** Best cost for one line: lowest effective vendor rate, else the service's standard cost. */
export function estimateCost(
  basis: CostBasis | undefined,
  serviceId: string,
  uom: string,
  currency: string,
  date: string,
): CostEstimate | undefined {
  if (!basis || !serviceId || !currency) return undefined;
  const day = (date || new Date().toISOString()).slice(0, 10);
  const vendor = basis.vendorLines
    .filter(
      (v) =>
        v.serviceId === serviceId &&
        same(v.currency, currency) &&
        (!uom || !v.uom || same(v.uom, uom)) &&
        v.from.slice(0, 10) <= day &&
        (!v.to || v.to.slice(0, 10) >= day),
    )
    .sort((a, b) => a.unitRate - b.unitRate);
  const best = vendor[0];
  if (best)
    return {
      unitCost: best.unitRate,
      source: 'vendor',
      vendorName: best.vendorName,
      label:
        vendor.length > 1
          ? `Lowest of ${vendor.length} vendor rates · ${best.vendorName}`
          : `Vendor rate · ${best.vendorName}`,
    };
  const s = basis.services.get(serviceId);
  if (s && s.standardCost != null && (!s.currency || same(s.currency, currency)))
    return { unitCost: s.standardCost, source: 'standard', label: 'Standard cost of the service' };
  return undefined;
}

export interface Margin {
  cost: number;
  margin: number;
  /** Margin as a share of the selling amount; undefined when the amount is zero. */
  pct: number | undefined;
}

/** Margin for an amount against an estimated cost. */
export function margin(amount: number, cost: number): Margin {
  return { cost, margin: amount - cost, pct: amount > 0 ? ((amount - cost) / amount) * 100 : undefined };
}

export interface MarginLine {
  serviceId: string;
  uom: string;
  quantity: number;
  /** Selling amount of the line; undefined when the line is not priced yet. */
  amount: number | undefined;
  /** Unit cost the user typed (internal, not saved); overrides the estimate. */
  unitCost?: number;
}
export interface MarginTotals {
  revenue: number;
  cost: number;
  margin: number;
  pct: number | undefined;
  /** Lines with a service but no cost estimate or no price: left out of the totals. */
  missing: number;
  counted: number;
}

/** Totals over the lines that have both a price and a cost estimate. */
export function marginTotals(
  lines: MarginLine[],
  basis: CostBasis | undefined,
  currency: string,
  date: string,
): MarginTotals {
  let revenue = 0;
  let cost = 0;
  let missing = 0;
  let counted = 0;
  for (const l of lines) {
    if (!l.serviceId) continue;
    const unit = l.unitCost ?? estimateCost(basis, l.serviceId, l.uom, currency, date)?.unitCost;
    if (unit === undefined || l.amount === undefined) {
      missing++;
      continue;
    }
    counted++;
    revenue += l.amount;
    cost += unit * l.quantity;
  }
  return { ...margin(revenue, cost), revenue, missing, counted };
}

interface Paged<T> {
  items: T[];
}
type Raw = Record<string, unknown>;
const items = <T>(r: Paged<T> | T[]) => (Array.isArray(r) ? r : (r.items ?? []));

/** Turn API rows into a cost basis (exported for tests). */
export function toCostBasis(cards: Raw[], services: Raw[]): CostBasis {
  const vendorLines: VendorCostLine[] = [];
  for (const c of cards) {
    if (!same(String(c.status ?? ''), 'Active')) continue;
    for (const l of (c.lines as Raw[] | undefined) ?? []) {
      const rate = num(l.unitRate);
      if (rate === undefined || (l.status && !same(String(l.status), 'Active'))) continue;
      vendorLines.push({
        serviceId: String(l.serviceId ?? ''),
        uom: String(l.unitOfMeasure ?? ''),
        unitRate: rate,
        currency: String(c.currency ?? ''),
        vendorName: String(c.vendorName ?? c.vendorCode ?? 'vendor'),
        from: String(c.effectiveFrom ?? ''),
        to: c.effectiveTo ? String(c.effectiveTo) : null,
      });
    }
  }
  const map = new Map<string, ServiceCost>();
  for (const s of services)
    map.set(String(s.id), {
      standardCost: num(s.standardCost) ?? null,
      currency: typeof s.currencyCode === 'string' ? s.currencyCode : null,
    });
  return { vendorLines, services: map };
}

/** Most active buying cards read for their lines (each needs its own GET). */
const MAX_CARDS = 50;

/** The cost basis, or `visible: false` for users who may not see buying costs. */
export function useCostBasis(enabled: boolean): { visible: boolean; basis?: CostBasis; loading: boolean } {
  const principal = useSession().principal;
  const visible = !!principal && principal.actorType === 'staff' && hasPermission(principal, COST_PERMISSION);
  const q = useQuery({
    queryKey: ['commercial', 'cost-basis'],
    enabled: enabled && visible,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const [cardList, services] = await Promise.all([
        api.get<Paged<Raw> | Raw[]>('/api/v1/pricing/buying-rate-cards', {
          signal,
          query: { status: 'Active', page: 1, pageSize: MAX_CARDS },
        }),
        api
          .get<Paged<Raw> | Raw[]>('/api/v1/master/services?page=1&pageSize=100', { signal })
          .catch(() => [] as Raw[]),
      ]);
      const cards = await Promise.all(
        items(cardList)
          .slice(0, MAX_CARDS)
          .map((c) =>
            api
              .get<Raw>(`/api/v1/pricing/buying-rate-cards/${encodeURIComponent(String(c.id))}`, { signal })
              .catch(() => c),
          ),
      );
      return toCostBasis(cards, items(services));
    },
  });
  return { visible, basis: visible ? q.data : undefined, loading: visible && enabled && q.isPending };
}
