import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/shared/api/http';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Combobox } from '@/shared/ui/Combobox';
import { inputClasses } from '@/shared/ui/Field';
import type { Row } from '@/features/ops-shared/ops-ui';
import { COM, money, useComGet, words, type Paged, type RatePick } from './commercial-api';

/**
 * Priced service lines shared by the quotation and sales-order document pages.
 * Each line looks up the customer's agreed rate (POST /quotations/select-rate) as soon as service, unit
 * and quantity are known; a manual price needs the `manual_price` permission and a reason; a line may be
 * left "price later" (UnpricedDraft — the document cannot be submitted/confirmed until it is priced).
 */
export interface ServiceRow {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  uomCode?: string | null;
  status: string;
}
interface UomRow {
  code: string;
  name: string;
  isActive?: boolean;
}
export interface Contact {
  id: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  jobTitle?: string | null;
  isPrimary: boolean;
  status?: string;
}
export interface Address {
  id: string;
  addressType: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  countryCode: string;
  isDefault: boolean;
  status?: string;
  purpose?: string | null;
}
export interface CustomerDetail {
  id: string;
  code: string;
  name: string;
  city?: string | null;
  countryCode?: string | null;
  trnMasked?: string | null;
  paymentTermsDays?: number | null;
  creditDays?: number | null;
  creditLimit?: number | null;
  contacts?: Contact[];
  addresses?: Address[];
}

export const useCustomerDetail = (id: string, enabled: boolean) => {
  const q = useComGet<CustomerDetail>(`/api/v1/master/customers/${encodeURIComponent(id)}`, enabled && !!id);
  const data = q.data?.id === id ? q.data : undefined;
  return {
    data,
    contacts: (data?.contacts ?? []).filter((c) => c.status !== 'Inactive'),
    addresses: (data?.addresses ?? []).filter((a) => a.status !== 'Inactive'),
  };
};

export const addressLabel = (a: Address) =>
  [a.addressLine1, a.addressLine2, a.city, a.countryCode].filter(Boolean).join(', ') +
  ` (${words(a.purpose || a.addressType)}${a.isDefault ? ', default' : ''})`;

export function CustomerCard({ c }: { c?: CustomerDetail }) {
  if (!c) return null;
  return (
    <div className="rounded-lg bg-surface-muted px-3 py-2 text-body-s">
      <p className="font-medium">
        {c.name} <span className="text-fg-muted">· {c.code}</span>
      </p>
      <p className="text-fg-muted">
        {[c.city, c.countryCode].filter(Boolean).join(', ') || '—'}
        {c.trnMasked ? ` · TRN ${c.trnMasked}` : ''}
        {c.paymentTermsDays != null ? ` · ${c.paymentTermsDays} days credit` : ''}
      </p>
    </div>
  );
}

export type Mode = 'rate' | 'manual' | 'later';
export interface PricedLine {
  key: number;
  serviceId: string;
  description: string;
  quantity: string;
  uom: string;
  mode: Mode;
  found?: RatePick;
  pick?: Row;
  finding: boolean;
  lookupError?: string;
  manualPrice: string;
  reason: string;
  remarks: string;
}

let seq = 1;
export const blankLine = (): PricedLine => ({
  key: seq++,
  serviceId: '',
  description: '',
  quantity: '1',
  uom: '',
  mode: 'rate',
  finding: false,
  manualPrice: '',
  reason: '',
  remarks: '',
});

/**
 * A saved quotation line as an editable line for "Copy to new quotation": agreed-rate lines are
 * looked up again, manual prices keep the price (the reason must be given again unless the server
 * returned it), unpriced lines stay "price later".
 */
export const copyLine = (l: {
  serviceId: string;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  unitSellingPrice: number;
  rateSourceType: string;
  isUnpriced: boolean;
  remarks?: unknown;
  manualPriceReason?: unknown;
}): PricedLine => {
  const later = l.isUnpriced || l.rateSourceType === 'UnpricedDraft';
  const manual = !later && l.rateSourceType === 'Manual';
  return {
    ...blankLine(),
    serviceId: l.serviceId,
    description: l.description,
    quantity: String(l.quantity),
    uom: l.unitOfMeasure,
    mode: later ? 'later' : manual ? 'manual' : 'rate',
    manualPrice: manual ? String(l.unitSellingPrice) : '',
    reason: manual && typeof l.manualPriceReason === 'string' ? l.manualPriceReason : '',
    remarks: typeof l.remarks === 'string' ? l.remarks : '',
  };
};

/** The agreed rate (or the user's chosen candidate) for a line. */
const chosenRate = (l: PricedLine): Row | undefined =>
  l.pick ??
  (l.found?.isMatch
    ? {
        rateSourceType: l.found.rateSourceType,
        rateCardId: l.found.rateCardId,
        rateLineId: l.found.rateLineId,
        rateVersion: l.found.rateVersion,
        unitRate: l.found.unitRate,
      }
    : undefined);

export const unitPrice = (l: PricedLine): number | undefined => {
  if (l.mode === 'later') return 0;
  if (l.mode === 'manual') return l.manualPrice.trim() === '' ? undefined : Number(l.manualPrice);
  const r = chosenRate(l);
  return r ? Number(r.unitRate) : undefined;
};

export const summarise = (lines: PricedLine[]) => ({
  subtotal: lines.reduce((s, l) => s + (unitPrice(l) ?? 0) * (Number(l.quantity) || 0), 0),
  unpriced: lines.filter((l) => l.mode === 'later' || unitPrice(l) === undefined).length,
});

/** First problem in the lines, or undefined. */
export const linesProblem = (lines: PricedLine[], requirePriced: boolean): string | undefined => {
  if (!lines.length) return 'Add at least one service.';
  for (const [i, l] of lines.entries()) {
    const n = `Line ${i + 1}`;
    if (!l.serviceId) return `${n}: choose the service.`;
    if (!l.uom) return `${n}: choose the unit.`;
    if (!(Number(l.quantity) > 0)) return `${n}: quantity must be more than zero.`;
    if (!l.description.trim()) return `${n}: enter the description.`;
    if (l.mode === 'rate' && !chosenRate(l))
      return `${n}: no agreed rate is selected — choose one, enter a manual price or price it later.`;
    if (l.mode === 'manual' && !(l.manualPrice.trim() && Number(l.manualPrice) >= 0))
      return `${n}: enter the price.`;
    if (l.mode === 'manual' && !l.reason.trim()) return `${n}: give the reason for the manual price.`;
    if (requirePriced && l.mode === 'later') return `${n}: price it before submitting, or save as a draft.`;
  }
  return undefined;
};

/** Pricing fields of CreateQuotationLineRequest / CreateSalesOrderLineRequest. */
export const linePricing = (l: PricedLine) => {
  if (l.mode === 'manual')
    return {
      unitSellingPrice: Number(l.manualPrice),
      rateSourceType: 'Manual',
      rateCardId: null,
      rateLineId: null,
      rateVersion: null,
      pricingOverrideAuditId: null,
      isUnpriced: false,
      manualPriceReason: l.reason.trim(),
    };
  if (l.mode === 'later')
    return {
      unitSellingPrice: 0,
      rateSourceType: 'UnpricedDraft',
      rateCardId: null,
      rateLineId: null,
      rateVersion: null,
      pricingOverrideAuditId: null,
      isUnpriced: true,
      manualPriceReason: null,
    };
  const r = chosenRate(l)!;
  return {
    unitSellingPrice: Number(r.unitRate),
    rateSourceType: r.rateSourceType,
    rateCardId: r.rateCardId,
    rateLineId: r.rateLineId,
    rateVersion: r.rateVersion,
    pricingOverrideAuditId: null,
    isUnpriced: false,
    manualPriceReason: null,
  };
};

function useAll<T>(path: string, enabled: boolean) {
  return useQuery({
    queryKey: ['commercial', 'all', path],
    enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const r = await api.get<Paged<T> | T[]>(path, { signal });
      return Array.isArray(r) ? r : r.items;
    },
  });
}

interface Props {
  lines: PricedLine[];
  setLines: Dispatch<SetStateAction<PricedLine[]>>;
  customerId: string;
  currency: string;
  date: string;
  manualAllowed: boolean;
  caption: string;
  enabled: boolean;
  /** select-rate is a quotation endpoint: without quotation access, lines are priced manually or later. */
  rateLookup?: boolean;
}

export function PricedLinesTable({
  lines,
  setLines,
  customerId,
  currency,
  date,
  manualAllowed,
  caption,
  enabled,
  rateLookup = true,
}: Props) {
  const services = useAll<ServiceRow>('/api/v1/master/services?page=1&pageSize=100', enabled);
  const uoms = useAll<UomRow>('/api/v1/master/uoms', enabled);
  const serviceOpts = useMemo(
    () =>
      (services.data ?? [])
        .filter((s) => s.status === 'Active')
        .map((s) => ({ value: s.id, label: `${s.code} · ${s.name}`, keywords: s.description ?? undefined })),
    [services.data],
  );
  const uomOpts = useMemo(
    () =>
      (uoms.data ?? [])
        .filter((u) => u.isActive !== false)
        .map((u) => ({ value: u.code, label: `${u.code} · ${u.name}` })),
    [uoms.data],
  );

  const patch = (key: number, p: Partial<PricedLine>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));

  // Look up the agreed rate for every line whose inputs changed.
  const lookups = lines
    .map((l) =>
      l.mode === 'rate' ? `${customerId}|${currency}|${date}|${l.serviceId}|${l.uom}|${l.quantity}` : '',
    )
    .join('§');
  useEffect(() => {
    const timers = lines
      .filter(
        (l) =>
          rateLookup && l.mode === 'rate' && customerId && l.serviceId && l.uom && Number(l.quantity) > 0,
      )
      .map((l) =>
        window.setTimeout(() => {
          patch(l.key, { finding: true, found: undefined, pick: undefined, lookupError: undefined });
          api
            .post<RatePick>(`${COM}/quotations/select-rate`, {
              customerId,
              serviceId: l.serviceId,
              currency,
              unitOfMeasure: l.uom,
              effectiveDate: date,
              selectedRateCardId: null,
              selectedRateLineId: null,
              selectedRateVersion: null,
              quantity: Number(l.quantity),
            })
            .then((r) => patch(l.key, { finding: false, found: r }))
            .catch(() =>
              patch(l.key, {
                finding: false,
                lookupError: 'Rate lookup failed. Try again or price it another way.',
              }),
            );
        }, 350),
      );
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when a lookup input changes
  }, [lookups]);

  const cur = currency || 'AED';
  return (
    <div className="space-y-3">
      {!customerId ? (
        <p className="text-caption text-fg-muted">Choose the customer first so agreed rates can be found.</p>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-border-subtle">
        <table className="w-full min-w-[900px] text-body-s">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted text-left text-caption uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="w-8 px-2 py-2">
                #
              </th>
              <th scope="col" className="w-[24%] px-2 py-2">
                Service
              </th>
              <th scope="col" className="px-2 py-2">
                Description
              </th>
              <th scope="col" className="w-20 px-2 py-2 text-right">
                Qty
              </th>
              <th scope="col" className="w-32 px-2 py-2">
                Unit
              </th>
              <th scope="col" className="w-[19%] px-2 py-2 text-right">
                Unit price ({cur})
              </th>
              <th scope="col" className="w-28 px-2 py-2 text-right">
                Amount
              </th>
              <th scope="col" className="w-10 px-2 py-2">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const n = i + 1;
              const price = unitPrice(l);
              const cands = l.found?.candidates ?? [];
              return (
                <tr key={l.key} className="border-t border-border-subtle align-top">
                  <td className="px-2 py-2 tabular-nums text-fg-muted">{n}</td>
                  <td className="px-2 py-1.5">
                    <Combobox
                      ariaLabel={`Service line ${n}`}
                      options={serviceOpts}
                      value={l.serviceId}
                      placeholder={services.isPending ? 'Loading…' : 'Search service…'}
                      onChange={(v) => {
                        const s = services.data?.find((x) => x.id === v);
                        patch(l.key, {
                          serviceId: v,
                          description: s ? s.description || s.name : l.description,
                          uom: s?.uomCode ?? l.uom,
                          mode: 'rate',
                        });
                      }}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      aria-label={`Description line ${n}`}
                      className={`${inputClasses} h-9`}
                      value={l.description}
                      onChange={(e) => patch(l.key, { description: e.target.value })}
                    />
                    <input
                      aria-label={`Line note ${n}`}
                      placeholder="Note (optional)"
                      className={`${inputClasses} mt-1 h-8 text-caption`}
                      value={l.remarks}
                      onChange={(e) => patch(l.key, { remarks: e.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      aria-label={`Quantity line ${n}`}
                      inputMode="decimal"
                      className={`${inputClasses} h-9 text-right`}
                      value={l.quantity}
                      onChange={(e) => patch(l.key, { quantity: e.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <Combobox
                      ariaLabel={`Unit line ${n}`}
                      options={uomOpts}
                      value={l.uom}
                      onChange={(v) => patch(l.key, { uom: v })}
                    />
                  </td>
                  <td className="space-y-1 px-2 py-1.5">
                    <select
                      aria-label={`Pricing line ${n}`}
                      className={`${inputClasses} h-9`}
                      value={l.mode}
                      onChange={(e) => patch(l.key, { mode: e.target.value as Mode })}
                    >
                      <option value="rate">Agreed rate</option>
                      {manualAllowed ? <option value="manual">Manual price</option> : null}
                      <option value="later">Price later</option>
                    </select>
                    {l.mode === 'rate' ? (
                      l.finding ? (
                        <p className="text-caption text-fg-muted" role="status">
                          Finding rate…
                        </p>
                      ) : l.lookupError ? (
                        <p className="text-caption text-danger">{l.lookupError}</p>
                      ) : l.found?.isMatch ? (
                        <p className="text-right" role="status">
                          <Badge tone="success">{words(l.found.rateSourceType)}</Badge>{' '}
                          <span className="font-medium tabular-nums">{money(l.found.unitRate)}</span>
                        </p>
                      ) : cands.length ? (
                        <select
                          aria-label={`Choose rate line ${n}`}
                          className={`${inputClasses} h-9`}
                          value={String(l.pick?.rateLineId ?? '')}
                          onChange={(e) =>
                            patch(l.key, {
                              pick: cands.find((c) => String(c.rateLineId) === e.target.value),
                            })
                          }
                        >
                          <option value="">Choose a rate…</option>
                          {cands.map((c) => (
                            <option key={String(c.rateLineId)} value={String(c.rateLineId)}>
                              {String(c.rateCardCode ?? '')} · {money(c.unitRate)} /{' '}
                              {String(c.unitOfMeasure ?? '')}
                            </option>
                          ))}
                        </select>
                      ) : !rateLookup ? (
                        <p className="text-caption text-warning">
                          Agreed rates need quotation access — enter a manual price or price it later.
                        </p>
                      ) : l.found ? (
                        <p className="text-caption text-warning">
                          No agreed rate.{' '}
                          {manualAllowed ? 'Enter a manual price or price it later.' : 'Price it later.'}
                        </p>
                      ) : (
                        <p className="text-caption text-fg-muted">Choose service and unit</p>
                      )
                    ) : null}
                    {l.mode === 'manual' ? (
                      <>
                        <input
                          aria-label={`Manual price line ${n}`}
                          inputMode="decimal"
                          placeholder="Price"
                          className={`${inputClasses} h-9 text-right`}
                          value={l.manualPrice}
                          onChange={(e) => patch(l.key, { manualPrice: e.target.value })}
                        />
                        <input
                          aria-label={`Manual price reason line ${n}`}
                          placeholder="Reason for manual price"
                          className={`${inputClasses} h-8 text-caption`}
                          value={l.reason}
                          onChange={(e) => patch(l.key, { reason: e.target.value })}
                        />
                      </>
                    ) : null}
                    {l.mode === 'later' ? (
                      <p className="text-caption text-fg-muted">Priced before submitting</p>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-right font-medium tabular-nums">
                    {price === undefined || l.mode === 'later'
                      ? '—'
                      : money(price * (Number(l.quantity) || 0))}
                  </td>
                  <td className="px-2 py-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove line ${n}`}
                      disabled={lines.length <= 1}
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      icon={<Trash2 aria-hidden="true" />}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        icon={<Plus aria-hidden="true" />}
        onClick={() => setLines((ls) => [...ls, blankLine()])}
      >
        Add service
      </Button>
    </div>
  );
}

/** Totals block under the lines (VAT is applied on the invoice from each service's VAT setting). */
export function LinesTotals({
  subtotal,
  unpriced,
  currency,
}: {
  subtotal: number;
  unpriced: number;
  currency: string;
}) {
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1.5 text-body-s">
      <div className="flex justify-between gap-4">
        <dt className="text-fg-muted">Subtotal</dt>
        <dd className="tabular-nums">{money(subtotal, currency)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt className="text-fg-muted">VAT</dt>
        <dd className="text-fg-muted">Added on the invoice</dd>
      </div>
      <div className="flex justify-between gap-4 border-t border-border-subtle pt-1.5 text-body font-semibold">
        <dt>Total (excl. VAT)</dt>
        <dd className="tabular-nums">{money(subtotal, currency)}</dd>
      </div>
      {unpriced ? (
        <div>
          <p className="text-caption text-warning">
            {unpriced} {unpriced === 1 ? 'line is' : 'lines are'} not priced yet.
          </p>
        </div>
      ) : null}
    </dl>
  );
}
