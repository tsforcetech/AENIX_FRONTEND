import { useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { api } from '@/shared/api/http';
import { ItemTable } from '@/shared/ui/ItemTable';
import { TotalsPanel } from '@/shared/ui/DocumentForm';
import { Combobox } from '@/shared/ui/Combobox';
import { inputClasses } from '@/shared/ui/Field';
import { pasteIntoRows, type PasteField } from '@/shared/ui/grid-paste';
import type { Rules } from '@/shared/ui/form-validation';
import type { Row } from '@/features/ops-shared/ops-ui';
import { LineMargin } from './CostMargin';
import type { CostBasis } from './line-cost';
import type { LineDetails } from './doc-full-save';
import { COM, money, useComGet, words, type Paged, type RatePick } from './commercial-api';

/**
 * Priced service lines shared by the quotation and sales-order document pages.
 * Each line looks up the customer's agreed rate (POST /quotations/select-rate) as soon as service, unit
 * and quantity are known; a manual price needs the `manual_price` permission and a reason; a line may be
 * left "price later" (UnpricedDraft — the document cannot be submitted/confirmed until it is priced).
 *
 * QUOTE-FAST: there is no pricing-mode choice. One price box per line: the agreed rate fills it; typing
 * a different price makes the line manual (a reason box appears under it only when it overrides an agreed
 * or standard rate — with no rate, the price is simply typed and the default reason is sent); typing the agreed rate back
 * (or "Use agreed rate") returns it to the agreed rate; "Price later" is a small button under it. The
 * line's `mode` is derived from those actions; the request body (`linePricing`) is unchanged.
 */
export interface ServiceRow {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  uomCode?: string | null;
  status: string;
  /** ServiceDto: the default selling price, used when no agreed rate is found. */
  standardSellingPrice?: number | string | null;
  currencyCode?: string | null;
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
  /** The proposal template that added this line (QUOTE-FAST), so a new template replaces it. */
  origin?: string;
  /** The agreed-rate choice is open (several candidate rates). */
  choosing?: boolean;
  /** The service's standard selling price for the document currency (null: none); `stdKey` = service|currency. */
  std?: number | null;
  stdKey?: string;
  /** Unit cost typed by the user (internal estimate, not saved); undefined = the looked-up estimate. */
  cost?: string;
  /** DOC-EDIT-1: the saved line this row edits (undefined for a new row). */
  savedId?: string;
  /** DOC-EDIT-1: the row's pricing inputs when loaded; while they still match, the saved price stands. */
  savedKey?: string;
  /** DOC-EDIT-1: the saved price (agreed rate, standard price or approved override) of a saved row. */
  saved?: Row;
  /** R3-COM: discount, charge, project/site, vendor and cost under "Line details" (edit screen only). */
  details?: LineDetails;
  /** R3-COM: a saved row's details as loaded (to send only what changed). */
  detailsBase?: LineDetails;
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

/** The inputs that decide a line's price (DOC-EDIT-1: a saved row keeps its price while they match). */
export const pricingKey = (l: Pick<PricedLine, 'mode' | 'serviceId' | 'uom' | 'quantity' | 'details'>) =>
  `${l.mode}|${l.serviceId}|${l.uom}|${Number(l.quantity)}|${l.details?.projectId ?? ''}|${l.details?.siteId ?? ''}`;

/** A saved row whose pricing inputs are as loaded: it is not looked up again and keeps its saved price. */
export const untouched = (l: PricedLine) => l.savedKey !== undefined && l.savedKey === pricingKey(l);
const savedRate = (l: PricedLine) => (untouched(l) ? l.saved : undefined);

/**
 * A saved quotation or sales-order line as an editable row of the one-screen edit (DOC-EDIT-1). Unlike
 * `copyLine`, the saved price stands (it is not looked up again) until the service, unit, quantity or
 * pricing mode changes.
 */
export const savedLine = (l: {
  id: string;
  serviceId: string;
  description: string;
  quantity: number | string;
  unitOfMeasure: string;
  unitSellingPrice: number | string;
  rateSourceType?: string | null;
  rateCardId?: string | null;
  rateLineId?: string | null;
  rateVersion?: number | string | null;
  pricingOverrideAuditId?: string | null;
  isUnpriced?: boolean | null;
  remarks?: unknown;
  manualPriceReason?: unknown;
}): PricedLine => {
  const row = copyLine({
    serviceId: l.serviceId,
    description: l.description,
    quantity: Number(l.quantity),
    unitOfMeasure: l.unitOfMeasure,
    unitSellingPrice: Number(l.unitSellingPrice),
    rateSourceType: l.rateSourceType ?? '',
    isUnpriced: !!l.isUnpriced,
    remarks: l.remarks,
    manualPriceReason: l.manualPriceReason,
  });
  return {
    ...row,
    savedId: l.id,
    savedKey: pricingKey(row),
    saved:
      row.mode === 'rate'
        ? {
            rateSourceType: l.rateSourceType ?? null,
            rateCardId: l.rateCardId ?? null,
            rateLineId: l.rateLineId ?? null,
            rateVersion: l.rateVersion ?? null,
            pricingOverrideAuditId: l.pricingOverrideAuditId ?? null,
            unitRate: Number(l.unitSellingPrice),
          }
        : undefined,
  };
};

/**
 * The price a line starts from: the agreed rate (or the user's chosen candidate); else, when no agreed
 * rate exists, the service's standard selling price (rate source `StandardServicePrice`, which the server
 * checks against the service master). The standard price shows at once while the agreed rate is looked up.
 */
const chosenRate = (l: PricedLine): Row | undefined =>
  l.pick ??
  savedRate(l) ??
  (l.found?.isMatch
    ? {
        rateSourceType: l.found.rateSourceType,
        rateCardId: l.found.rateCardId,
        rateLineId: l.found.rateLineId,
        rateVersion: l.found.rateVersion,
        unitRate: l.found.unitRate,
      }
    : l.std != null && !l.found?.candidates?.length
      ? {
          rateSourceType: STANDARD_PRICE,
          rateCardId: null,
          rateLineId: null,
          rateVersion: null,
          unitRate: l.std,
        }
      : undefined);
export const STANDARD_PRICE = 'StandardServicePrice';

/**
 * BE-153 (Dec-21 delta): when the customer has an agreed selling rate (negotiated or price list) the
 * server rejects a manual price unless an approved price override is attached. The service's standard
 * price is not an agreed rate, so it can still be typed over.
 */
export const agreedRateOf = (l: PricedLine): Row | undefined => {
  const r = chosenRate(l);
  if (r && r.rateSourceType !== STANDARD_PRICE) return r;
  return l.found?.candidates?.length ? l.found.candidates[0] : undefined;
};
const agreedMessage = (n: string) =>
  `${n}: the customer has an agreed rate for this service. Use it — a different price needs an approved price override.`;

/** The reason sent with a typed-over price when the user gives none (the server requires one). */
export const autoReason = (l: PricedLine) => {
  const r = chosenRate(l);
  return r ? `Edited from rate ${Number(r.unitRate).toFixed(2)}` : 'Price entered by hand';
};

export const unitPrice = (l: PricedLine): number | undefined => {
  if (l.mode === 'later') return 0;
  if (l.mode === 'manual') return l.manualPrice.trim() === '' ? undefined : Number(l.manualPrice);
  const r = chosenRate(l);
  return r ? Number(r.unitRate) : undefined;
};

/** The unit cost the user typed, if any (a valid, non-negative number). */
export const editedCost = (l: PricedLine): number | undefined => {
  if (l.cost === undefined || l.cost.trim() === '') return undefined;
  const n = Number(l.cost);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Lines in the shape the internal cost & margin view reads. */
export const marginLines = (lines: PricedLine[]) =>
  lines.map((l) => {
    const p = unitPrice(l);
    const quantity = Number(l.quantity) || 0;
    return {
      serviceId: l.serviceId,
      uom: l.uom,
      quantity,
      amount: p === undefined || l.mode === 'later' ? undefined : p * quantity,
      unitCost: editedCost(l),
    };
  });

export const summarise = (lines: PricedLine[]) => ({
  subtotal: lines.reduce((s, l) => s + (unitPrice(l) ?? 0) * (Number(l.quantity) || 0), 0),
  unpriced: lines.filter((l) => l.mode === 'later' || unitPrice(l) === undefined).length,
});

/** The agreed rate for this line is still on its way (debounce or request in flight). */
const lookupPending = (l: PricedLine, lookups: boolean) =>
  !untouched(l) && (l.finding || (lookups && !l.found && !l.lookupError));

/** Some line waits for its agreed rate (a save can wait for it instead of failing). */
export const ratesPending = (lines: PricedLine[]) =>
  lines.some(
    (l) =>
      l.mode === 'rate' && l.serviceId && l.uom && !l.pick && !l.found?.isMatch && lookupPending(l, true),
  );

/** Why a line that should carry the agreed rate has no price yet. */
const noRateMessage = (l: PricedLine, n: string, lookups = true) =>
  lookupPending(l, lookups)
    ? `${n}: the agreed rate is still being looked up — try again in a moment.`
    : l.found?.candidates?.length
      ? `${n}: choose one of the agreed rates, type a price or price it later.`
      : `${n}: enter the price or price it later.`;

/** First problem in the lines, or undefined. */
export const linesProblem = (lines: PricedLine[], requirePriced: boolean): string | undefined => {
  if (!lines.length) return 'Add at least one service.';
  for (const [i, l] of lines.entries()) {
    const n = `Line ${i + 1}`;
    if (!l.serviceId) return `${n}: choose the service.`;
    if (!l.uom) return `${n}: choose the unit.`;
    if (!(Number(l.quantity) > 0)) return `${n}: quantity must be more than zero.`;
    if (!l.description.trim()) return `${n}: enter the description.`;
    if (l.mode === 'rate' && !chosenRate(l)) return noRateMessage(l, n);
    if (l.mode === 'manual' && !(l.manualPrice.trim() && Number(l.manualPrice) >= 0))
      return `${n}: enter the price.`;
    if (l.mode === 'manual' && agreedRateOf(l)) return agreedMessage(n);
    if (requirePriced && l.mode === 'later') return `${n}: price it before submitting, or save as a draft.`;
  }
  return undefined;
};

/**
 * The same line checks as `linesProblem`, per field, for validation as you go (UX-008-A): keys are
 * `lines.<i>.<field>` with the request's field names, so server errors land on the same cells.
 */
export const lineRules = (lines: PricedLine[], requirePriced: boolean, lookups = true): Rules => {
  const r: Rules = {};
  if (!lines.length) r.lines = 'Add at least one service.';
  lines.forEach((l, i) => {
    const n = `Line ${i + 1}`;
    const k = (f: string) => `lines.${i}.${f}`;
    if (!l.serviceId) r[k('serviceId')] = `${n}: choose the service.`;
    if (!l.uom) r[k('unitOfMeasure')] = `${n}: choose the unit.`;
    if (!(Number(l.quantity) > 0)) r[k('quantity')] = `${n}: quantity must be more than zero.`;
    if (!l.description.trim()) r[k('description')] = `${n}: enter the description.`;
    if (l.mode === 'rate' && l.serviceId && l.uom && !chosenRate(l))
      r[k(lookupPending(l, lookups) || l.found?.candidates?.length ? 'rateSourceType' : 'unitSellingPrice')] =
        noRateMessage(l, n, lookups);
    if (l.mode === 'manual' && !(l.manualPrice.trim() && Number(l.manualPrice) >= 0))
      r[k('unitSellingPrice')] = `${n}: enter the price.`;
    else if (l.mode === 'manual' && agreedRateOf(l)) r[k('unitSellingPrice')] = agreedMessage(n);
    if (requirePriced && l.mode === 'later')
      r[k('rateSourceType')] = `${n}: price it before submitting, or save as a draft.`;
  });
  return r;
};

/** A line nobody has typed into yet (Ctrl/⌘+Backspace may remove it). */
export const isBlankLine = (l: PricedLine) =>
  !l.serviceId && !l.description.trim() && !l.remarks.trim() && !l.manualPrice.trim() && !l.reason.trim();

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
      manualPriceReason: l.reason.trim() || autoReason(l),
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
    // A saved row priced by an approved override keeps it (BE-153); a looked-up rate has none.
    pricingOverrideAuditId: (r.pricingOverrideAuditId as string | null | undefined) ?? null,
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

/** The service list the lines pick from (same cache as the table). */
export const useServiceList = (enabled: boolean) =>
  useAll<ServiceRow>('/api/v1/master/services?page=1&pageSize=100', enabled);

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
  /** The message to show under a line cell (`lines.<i>.<field>`), from useFormValidation. */
  fieldError?: (name: string) => string | undefined;
  /** Internal cost & margin hint under each amount (only for users who may see buying costs). */
  costBasis?: CostBasis;
  showCost?: boolean;
  /**
   * R3-COM: "Line details" under each line (edit screen): discount, charge, project/site, vendor and cost.
   * `open` forces a row open (e.g. it has a problem); `summary` is shown next to the toggle.
   */
  details?: {
    render: (l: PricedLine, n: number, i: number) => ReactNode;
    summary: (l: PricedLine) => string;
    open: (i: number) => boolean;
  };
}

/** A line cell's control with its validation name and, when it has one, its message underneath. */
function Cell({
  name,
  paste,
  error,
  children,
}: {
  name: string;
  paste?: string;
  error?: string;
  children: (a: { invalid?: boolean; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div data-field-name={name} data-paste-field={paste}>
      {children({ invalid: !!error || undefined, describedBy: error ? id : undefined })}
      {error ? (
        <p id={id} className="mt-1 text-left text-caption font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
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
  fieldError,
  costBasis,
  showCost = false,
  details,
}: Props) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const detailsId = useId();
  const toggle = (key: number) =>
    setOpened((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const err = (i: number, f: string) => fieldError?.(`lines.${i}.${f}`);
  const services = useServiceList(enabled);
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
  /** Choosing a service fills the description and unit from it and looks up the agreed rate. */
  const withService = (l: PricedLine, v: string): Partial<PricedLine> => {
    const s = services.data?.find((x) => x.id === v);
    return {
      serviceId: v,
      description: s ? s.description || s.name : l.description,
      uom: s?.uomCode ?? l.uom,
      mode: 'rate',
      manualPrice: '',
      reason: '',
      choosing: false,
      std: undefined,
      stdKey: undefined,
      cost: undefined,
    };
  };
  // Spreadsheet paste order (UX-008-A): Service · Description · Quantity · Unit · Note.
  const pasteFields: PasteField<PricedLine>[] = [
    {
      key: 'service',
      kind: 'pick',
      options: serviceOpts,
      set: (l, v) => ({ ...l, ...withService(l, v) }),
    },
    { key: 'description', kind: 'text', set: (l, v) => ({ ...l, description: v }) },
    { key: 'quantity', kind: 'number', set: (l, v) => ({ ...l, quantity: v }) },
    { key: 'unit', kind: 'pick', options: uomOpts, set: (l, v) => ({ ...l, uom: v }) },
    { key: 'note', kind: 'text', set: (l, v) => ({ ...l, remarks: v }) },
  ];

  // Look up the agreed rate for every line whose inputs changed.
  const lookups = lines
    .map((l) =>
      // Manual lines are looked up too, so "Use agreed rate" can offer it.
      l.mode !== 'later' && !untouched(l)
        ? `${customerId}|${currency}|${date}|${l.serviceId}|${l.uom}|${l.quantity}|${l.details?.projectId ?? ''}|${l.details?.siteId ?? ''}`
        : '',
    )
    .join('§');
  useEffect(() => {
    const timers = lines
      .filter(
        (l) =>
          rateLookup &&
          l.mode !== 'later' &&
          !untouched(l) &&
          customerId &&
          l.serviceId &&
          l.uom &&
          Number(l.quantity) > 0,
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
              // BE-186: project- or site-specific rates match only when the line names them.
              ...(l.details
                ? { customerProjectId: l.details.projectId || null, warehouseId: l.details.siteId || null }
                : {}),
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

  // The service's standard selling price (same currency, or none set) for every line, once the service
  // list is in: it fills the price box at once when no agreed rate is found.
  useEffect(() => {
    const list = services.data;
    if (!list) return;
    const want = (l: PricedLine) => `${l.serviceId}|${currency}`;
    if (!lines.some((l) => l.serviceId && l.stdKey !== want(l))) return;
    setLines((ls) =>
      ls.map((l) => {
        if (!l.serviceId || l.stdKey === want(l)) return l;
        const s = list.find((x) => x.id === l.serviceId);
        const price = s?.standardSellingPrice;
        const n = price === null || price === undefined || price === '' ? NaN : Number(price);
        const sameCur =
          !s?.currencyCode || !currency || s.currencyCode.toUpperCase() === currency.toUpperCase();
        return { ...l, std: Number.isFinite(n) && sameCur ? n : null, stdKey: want(l) };
      }),
    );
  }, [services.data, lines, currency, setLines]);

  const cur = currency || 'AED';
  const pricing = (l: PricedLine, n: number, i: number) => {
    const cands = l.found?.candidates ?? [];
    const rate = chosenRate(l);
    const later = l.mode === 'later';
    const manual = l.mode === 'manual';
    const looking =
      !later &&
      !untouched(l) &&
      (l.finding || (rateLookup && customerId && l.serviceId && l.uom && !l.found && !l.lookupError));
    const choosing = !later && !manual && cands.length > 0 && (l.choosing || !rate);
    // Without manual_price: the agreed rate is read-only; with none, the line can only be priced later.
    const noRate = !rate && !looking && !choosing && (!!l.found || !!l.lookupError || !rateLookup);
    // An agreed rate is fixed: typing over it would be rejected without an approved override (BE-153).
    const agreedFixed = !manual && !!rate && rate.rateSourceType !== STANDARD_PRICE;
    const locked = (!manualAllowed && !manual) || agreedFixed;
    const shown = later ? 'Later' : manual ? l.manualPrice : rate ? String(Number(rate.unitRate)) : '';
    const onPrice = (v: string) => {
      if (rate && v.trim() !== '' && Number(v) === Number(rate.unitRate))
        patch(l.key, { mode: 'rate', manualPrice: '', reason: '' });
      else patch(l.key, { mode: 'manual', manualPrice: v });
    };
    const agreed = manual ? rate : undefined;
    const small =
      'rounded text-caption font-medium text-fg-secondary underline-offset-2 hover:text-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30';
    return (
      <Cell name="rateSourceType" error={err(i, 'rateSourceType')}>
        {() => (
          <div className="space-y-1 text-right">
            <Cell name="unitSellingPrice" error={err(i, 'unitSellingPrice')}>
              {(a) => (
                <input
                  aria-label={`Price line ${n}`}
                  aria-invalid={a.invalid}
                  aria-describedby={a.describedBy}
                  inputMode="decimal"
                  placeholder={looking ? 'Finding…' : 'Price'}
                  className={`${inputClasses} h-9 text-right tabular-nums read-only:bg-surface-muted`}
                  title={
                    agreedFixed
                      ? 'Agreed rate — a different price needs an approved price override'
                      : undefined
                  }
                  value={shown}
                  disabled={later || (locked && noRate)}
                  readOnly={locked}
                  onChange={(e) => onPrice(e.target.value)}
                />
              )}
            </Cell>
            {choosing ? (
              <select
                aria-label={`Choose rate line ${n}`}
                className={`${inputClasses} h-8 text-caption`}
                value={String(l.pick?.rateLineId ?? '')}
                onChange={(e) =>
                  patch(l.key, {
                    pick: cands.find((c) => String(c.rateLineId) === e.target.value),
                    choosing: false,
                  })
                }
              >
                <option value="">{cands.length} agreed rates — choose…</option>
                {cands.map((c) => (
                  <option key={String(c.rateLineId)} value={String(c.rateLineId)}>
                    {String(c.rateCardCode ?? '')} · {money(c.unitRate)} / {String(c.unitOfMeasure ?? '')}
                  </option>
                ))}
              </select>
            ) : null}
            {later ? null : looking ? (
              <p className="text-caption text-fg-muted" role="status">
                Finding agreed rate…
              </p>
            ) : l.lookupError && !manual ? (
              <p className="text-caption text-danger">{l.lookupError}</p>
            ) : !manual && rate ? (
              cands.length > 1 ? (
                <button
                  type="button"
                  className={small}
                  aria-label={`Agreed rate ${String(l.pick?.rateCardCode ?? words(rate.rateSourceType))} line ${n} — change`}
                  onClick={() => patch(l.key, { choosing: true })}
                >
                  Agreed rate · {String(l.pick?.rateCardCode ?? words(rate.rateSourceType))}
                </button>
              ) : rate.rateSourceType === STANDARD_PRICE ? (
                <p className="text-caption text-fg-secondary" role="status">
                  Standard price · from the service
                </p>
              ) : (
                <p className="text-caption text-success" role="status">
                  Agreed rate · {words(rate.rateSourceType)}
                </p>
              )
            ) : manual && agreed ? (
              <button
                type="button"
                className={small}
                onClick={() => patch(l.key, { mode: 'rate', manualPrice: '', reason: '' })}
              >
                {agreed.rateSourceType === STANDARD_PRICE ? 'Use standard price' : 'Use agreed rate'}{' '}
                {money(agreed.unitRate)}
                <span className="sr-only"> line {n}</span>
              </button>
            ) : noRate && !manual && customerId && l.serviceId ? (
              <p className="text-caption text-fg-secondary">
                {!rateLookup
                  ? 'Type the price for this quotation.'
                  : manualAllowed
                    ? 'No agreed rate — type the price for this quotation.'
                    : 'No agreed rate — ask a manager or price later.'}
              </p>
            ) : null}
            {manual && !agreed && l.manualPrice.trim() !== '' ? (
              <p className="text-caption text-fg-secondary" role="status">
                Price entered for this quotation
              </p>
            ) : null}
            {manual && agreed ? (
              <Cell name="manualPriceReason" error={err(i, 'manualPriceReason')}>
                {(a) => (
                  <input
                    aria-label={`Reason for this price (line ${n})`}
                    aria-invalid={a.invalid}
                    aria-describedby={a.describedBy}
                    placeholder={`Reason (optional): ${autoReason(l)}`}
                    title="Sent with the price. Left empty, the text shown is sent."
                    className={`${inputClasses} h-8 text-caption`}
                    value={l.reason}
                    onChange={(e) => patch(l.key, { reason: e.target.value })}
                  />
                )}
              </Cell>
            ) : null}
            <button
              type="button"
              className={small}
              onClick={() =>
                patch(l.key, later ? { mode: 'rate', manualPrice: '', reason: '' } : { mode: 'later' })
              }
            >
              {later ? 'Price now' : 'Price later'}
              <span className="sr-only"> line {n}</span>
            </button>
          </div>
        )}
      </Cell>
    );
  };
  return (
    <div className="space-y-3">
      {!customerId ? (
        <p className="text-caption text-fg-muted">Choose the customer first so agreed rates can be found.</p>
      ) : null}
      <ItemTable
        caption={caption}
        rows={lines}
        rowKey={(l) => l.key}
        minWidth={showCost ? 1000 : 820}
        columns={[
          { key: 'item', header: 'Item / service details', required: true },
          { key: 'qty', header: 'Quantity', width: '9.5rem', required: true },
          { key: 'rate', header: `Rate (${cur})`, width: '15rem', align: 'right' },
          { key: 'amount', header: 'Amount', width: '8rem', align: 'right' },
          ...(showCost
            ? [{ key: 'cost', header: 'Cost & margin', width: '11rem', align: 'right' as const }]
            : []),
        ]}
        cell={(l, c, i) => {
          const n = i + 1;
          if (c.key === 'item')
            return (
              <div className="space-y-1">
                <Cell name="serviceId" paste="service" error={err(i, 'serviceId')}>
                  {(a) => (
                    <Combobox
                      ariaLabel={`Service line ${n}`}
                      options={serviceOpts}
                      value={l.serviceId}
                      invalid={a.invalid}
                      describedBy={a.describedBy}
                      placeholder={services.isPending ? 'Loading…' : 'Type or click to select a service'}
                      onChange={(v) => patch(l.key, withService(l, v))}
                    />
                  )}
                </Cell>
                <Cell name="description" paste="description" error={err(i, 'description')}>
                  {(a) => (
                    <input
                      aria-label={`Description line ${n}`}
                      aria-invalid={a.invalid}
                      aria-describedby={a.describedBy}
                      placeholder="Description"
                      className={`${inputClasses} h-9`}
                      value={l.description}
                      onChange={(e) => patch(l.key, { description: e.target.value })}
                    />
                  )}
                </Cell>
                <Cell name="remarks" paste="note">
                  {() => (
                    <input
                      aria-label={`Line note ${n}`}
                      placeholder="Note (optional)"
                      className={`${inputClasses} h-8 text-caption`}
                      value={l.remarks}
                      onChange={(e) => patch(l.key, { remarks: e.target.value })}
                    />
                  )}
                </Cell>
                {details ? (
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <button
                      type="button"
                      aria-expanded={opened.has(l.key) || details.open(i)}
                      aria-controls={`${detailsId}-${l.key}`}
                      className="rounded text-caption font-medium text-brand underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
                      onClick={() => toggle(l.key)}
                    >
                      Line details<span className="sr-only"> line {n}</span>
                    </button>
                    {details.summary(l) ? (
                      <span className="text-caption text-fg-muted">{details.summary(l)}</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          if (c.key === 'qty')
            return (
              <div className="space-y-1">
                <Cell name="quantity" paste="quantity" error={err(i, 'quantity')}>
                  {(a) => (
                    <input
                      aria-label={`Quantity line ${n}`}
                      aria-invalid={a.invalid}
                      aria-describedby={a.describedBy}
                      inputMode="decimal"
                      className={`${inputClasses} h-9 text-right`}
                      value={l.quantity}
                      onChange={(e) => patch(l.key, { quantity: e.target.value })}
                    />
                  )}
                </Cell>
                <Cell name="unitOfMeasure" paste="unit" error={err(i, 'unitOfMeasure')}>
                  {(a) => (
                    <Combobox
                      ariaLabel={`Unit line ${n}`}
                      options={uomOpts}
                      value={l.uom}
                      invalid={a.invalid}
                      describedBy={a.describedBy}
                      placeholder="Unit"
                      onChange={(v) => patch(l.key, { uom: v })}
                    />
                  )}
                </Cell>
              </div>
            );
          if (c.key === 'rate') return pricing(l, n, i);
          const price = unitPrice(l);
          const qty = Number(l.quantity) || 0;
          const amount = price === undefined || l.mode === 'later' ? undefined : price * qty;
          if (c.key === 'amount')
            return (
              <span className="block pt-2 font-medium">{amount === undefined ? '—' : money(amount)}</span>
            );
          return (
            <div className="pt-2">
              {l.serviceId ? (
                <LineMargin
                  basis={costBasis}
                  serviceId={l.serviceId}
                  uom={l.uom}
                  quantity={qty}
                  amount={amount}
                  currency={currency}
                  date={date}
                  n={n}
                  cost={l.cost}
                  onCost={(v) => patch(l.key, { cost: v })}
                />
              ) : (
                <span className="text-caption text-fg-muted">Pick a service</span>
              )}
            </div>
          );
        }}
        onRemove={(i) => setLines((ls) => ls.filter((_, j) => j !== i))}
        canRemove={() => lines.length > 1}
        onAdd={() => setLines((ls) => [...ls, blankLine()])}
        onInsert={(i) => setLines((ls) => [...ls.slice(0, i + 1), blankLine(), ...ls.slice(i + 1)])}
        // New lines are kept in order on the client until saved: the order is the document's line order.
        onMove={(from, to) =>
          setLines((ls) => {
            const next = [...ls];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved!);
            return next;
          })
        }
        isRowEmpty={isBlankLine}
        detail={
          details
            ? (l, i) =>
                opened.has(l.key) || details.open(i)
                  ? { id: `${detailsId}-${l.key}`, content: details.render(l, i + 1, i) }
                  : null
            : undefined
        }
        onPaste={({ row, field, cells }) => {
          const r = pasteIntoRows(lines, row, field, cells, pasteFields, blankLine);
          setLines(r.rows);
          return r.count;
        }}
      />
      <p className="hidden text-caption text-fg-muted md:block">
        Paste from Excel: copy the columns Service · Description · Quantity · Unit · Note and paste into a
        service box — lines are added as needed.
      </p>
    </div>
  );
}

/**
 * Totals under the lines. Quotations and sales orders carry no VAT: it is applied on the invoice from
 * each service's VAT setting, so the panel says so instead of estimating it.
 */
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
    <TotalsPanel
      rows={[
        { label: 'Sub total', value: money(subtotal, currency) },
        { label: 'VAT', value: 'Added on the invoice', muted: true },
        { label: `Total before VAT (${currency})`, value: money(subtotal, currency), total: true },
      ]}
      note={
        unpriced ? (
          <span className="text-warning">
            {unpriced} {unpriced === 1 ? 'line is' : 'lines are'} not priced yet.
          </span>
        ) : undefined
      }
    />
  );
}
