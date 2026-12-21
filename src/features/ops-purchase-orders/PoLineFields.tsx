import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { contractFields, type FormValues } from '@/shared/contract/schema';
import { SelectField } from '@/shared/ui/Field';
import { PickField } from '@/features/master-data/master-ui';
import { OpsFieldInput, opsValidate } from '@/features/ops-shared/fields';
import type { PagedResult } from '@/features/master-data/master-api';
import type { LookupSpec } from '@/features/master-data/registry';
import type { Paged } from '@/features/ops-jobs/jobs-api';
import { PO_RATE_SOURCES } from './po-api';

/**
 * Buying line editor for DirectProcurementLineRequest / AddOrUpdatePurchaseOrderLineRequest.
 * Server rules (ProcurementService.cs L1039–L1078):
 *   quantity > 0, unit cost ≥ 0, UOM required, service must be Active
 *   BuyingRateCard — card + rate line required; the server re-reads the rate (vendor/service/currency/UOM/date)
 *   Manual         — needs operations.procurement.manual_buying_price and a reason
 * vatCode must be an active VAT rate code on the PO date and match the order's code (BE-002: 400 otherwise).
 */
export const PO_LINE_SCHEMA = 'DirectProcurementLineRequest';
const SHOWN = [
  'description',
  'orderedQuantity',
  'unitOfMeasure',
  'agreedUnitBuyingCost',
  'manualCostReason',
  'vatCode',
];
const LOOKUPS: Record<string, LookupSpec> = {
  unitOfMeasure: { resource: 'uoms', value: 'code' },
  // BE-002: active VAT rates by code (the server rejects unknown codes and codes that differ from the order's).
  vatCode: { resource: 'vat-rates', value: 'code' },
};

interface ServiceRow {
  id: string;
  code: string;
  name: string;
  uomCode: string;
}

/** BuyingRateCardDto / BuyingRateLineDto (Pricing/Application/DTOs/PricingDtos.cs L3, L24). */
interface RateCard {
  id: string;
  code: string;
  name: string;
  currency: string;
  version: number;
  status: string;
  lines?: RateLine[];
}
interface RateLine {
  id: string;
  serviceId: string;
  serviceCode: string | null;
  unitOfMeasure: string;
  unitRate: number | string;
  rateCardVersion: number;
  status: string;
}

export function emptyPoLine(): FormValues {
  return {
    serviceId: '',
    description: '',
    orderedQuantity: '',
    unitOfMeasure: '',
    rateSourceType: 'Manual',
    buyingRateCardId: '',
    buyingRateLineId: '',
    buyingRateVersion: '',
    agreedUnitBuyingCost: '',
    manualCostReason: '',
    vatCode: '',
  };
}

/** Existing PurchaseOrderLineDto → editor values. */
export function poLineValues(l: Record<string, unknown>): FormValues {
  const out = emptyPoLine();
  for (const k of Object.keys(out)) {
    const v = l[k];
    if (v != null) out[k] = String(v);
  }
  return out;
}

export function validatePoLine(v: FormValues): Record<string, string> {
  const fields = contractFields(PO_LINE_SCHEMA).filter((f) => SHOWN.includes(f.name));
  const errs = opsValidate(fields, v);
  const qty = String(v.orderedQuantity ?? '').trim();
  if (!v.serviceId) errs.serviceId = 'Choose a service';
  if (!qty) errs.orderedQuantity = 'Enter ordered quantity';
  else if (Number(qty) <= 0) errs.orderedQuantity = 'Quantity must be more than zero';
  if (!String(v.unitOfMeasure ?? '').trim()) errs.unitOfMeasure = 'Enter unit of measure';
  if (v.rateSourceType === 'BuyingRateCard') {
    if (!v.buyingRateCardId) errs.buyingRateCardId = 'Choose a buying rate card';
    if (!v.buyingRateLineId) errs.buyingRateLineId = 'Choose a rate line';
  } else {
    const cost = String(v.agreedUnitBuyingCost ?? '').trim();
    if (!cost) errs.agreedUnitBuyingCost = 'Enter agreed unit buying cost';
    else if (Number(cost) < 0) errs.agreedUnitBuyingCost = 'Cost cannot be negative';
    if (!String(v.manualCostReason ?? '').trim())
      errs.manualCostReason = 'A manual buying cost needs a reason';
  }
  return errs;
}

const blank = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s ? s : null;
};

/** Request body for one line. Rate-card lines send the card's rate; the server re-checks it. */
export function poLineBody(v: FormValues): Record<string, unknown> {
  const card = v.rateSourceType === 'BuyingRateCard';
  return {
    serviceId: v.serviceId,
    description: blank(v.description),
    orderedQuantity: String(v.orderedQuantity).trim(),
    unitOfMeasure: String(v.unitOfMeasure).trim(),
    rateSourceType: v.rateSourceType,
    buyingRateCardId: card ? blank(v.buyingRateCardId) : null,
    buyingRateLineId: card ? blank(v.buyingRateLineId) : null,
    buyingRateVersion: card && blank(v.buyingRateVersion) ? Number(v.buyingRateVersion) : null,
    agreedUnitBuyingCost: String(v.agreedUnitBuyingCost ?? '').trim() || '0',
    manualCostReason: card ? null : blank(v.manualCostReason),
    vatCode: blank(v.vatCode),
  };
}

export function PoLineFields({
  vendorId,
  value,
  errors,
  onChange,
}: {
  vendorId: string;
  value: FormValues;
  errors: Record<string, string>;
  onChange: (v: FormValues) => void;
}) {
  const services = useQuery({
    queryKey: ['master', 'services', 'po-line'],
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<PagedResult<ServiceRow>>('/api/v1/master/services?status=Active&page=1&pageSize=100', {
        signal,
      }),
  });
  const useCard = value.rateSourceType === 'BuyingRateCard';
  const cards = useQuery({
    queryKey: ['pricing', 'buying-rate-cards', vendorId],
    enabled: useCard && !!vendorId,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<Paged<RateCard>>(
        `/api/v1/pricing/buying-rate-cards?vendorId=${encodeURIComponent(vendorId)}&status=Active&page=1&pageSize=100`,
        { signal },
      ),
  });
  const cardId = typeof value.buyingRateCardId === 'string' ? value.buyingRateCardId : '';
  const card = useQuery({
    queryKey: ['pricing', 'buying-rate-cards', 'detail', cardId],
    enabled: useCard && !!cardId,
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<RateCard>(`/api/v1/pricing/buying-rate-cards/${encodeURIComponent(cardId)}`, { signal }),
  });
  const rows = services.data?.items ?? [];
  const rateLines = (card.data?.lines ?? []).filter(
    (l) => l.status === 'Active' && (!value.serviceId || l.serviceId === value.serviceId),
  );
  const set = (patch: FormValues) => onChange({ ...value, ...patch });
  const pickService = (id: string) => {
    const s = rows.find((r) => r.id === id);
    const patch: FormValues = { serviceId: id, buyingRateLineId: '', buyingRateVersion: '' };
    if (s) {
      if (!value.unitOfMeasure) patch.unitOfMeasure = s.uomCode;
      if (!value.description) patch.description = s.name;
    }
    set(patch);
  };
  const pickRateLine = (id: string) => {
    const l = rateLines.find((x) => x.id === id);
    set({
      buyingRateLineId: id,
      buyingRateVersion: l ? String(l.rateCardVersion) : '',
      agreedUnitBuyingCost: l ? String(l.unitRate) : '',
      ...(l ? { unitOfMeasure: l.unitOfMeasure } : {}),
    });
  };
  const fields = contractFields(PO_LINE_SCHEMA).filter(
    (f) =>
      SHOWN.includes(f.name) &&
      !(useCard && (f.name === 'manualCostReason' || f.name === 'agreedUnitBuyingCost')),
  );
  return (
    <div className="form-grid">
      <PickField
        searchable
        label="Service"
        name="serviceId"
        required
        error={errors.serviceId}
        placeholder={services.isPending ? 'Loading services…' : 'Choose…'}
        hint={services.isError ? 'Service list unavailable for your account.' : undefined}
        options={rows.map((r) => ({ value: r.id, label: `${r.code} · ${r.name}` }))}
        value={typeof value.serviceId === 'string' ? value.serviceId : ''}
        onChange={(v) => pickService(v)}
      />
      <SelectField
        label="Buying cost source"
        name="rateSourceType"
        required
        options={PO_RATE_SOURCES.map((s) => ({
          value: s,
          label: s === 'BuyingRateCard' ? 'Vendor buying rate card' : 'Manual cost (needs approval right)',
        }))}
        value={String(value.rateSourceType ?? 'Manual')}
        onChange={(e) =>
          set({
            rateSourceType: e.target.value,
            buyingRateCardId: '',
            buyingRateLineId: '',
            buyingRateVersion: '',
          })
        }
      />
      {useCard ? (
        <>
          <PickField
            searchable
            label="Buying rate card"
            name="buyingRateCardId"
            required
            error={errors.buyingRateCardId}
            placeholder={!vendorId ? 'Choose the vendor first' : cards.isPending ? 'Loading…' : 'Choose…'}
            hint={cards.isError ? 'Rate cards unavailable for your account.' : undefined}
            options={(cards.data?.items ?? []).map((c) => ({
              value: c.id,
              label: `${c.code} · ${c.name} (${c.currency}, v${c.version})`,
            }))}
            value={cardId}
            onChange={(v) => set({ buyingRateCardId: v, buyingRateLineId: '', buyingRateVersion: '' })}
          />
          <SelectField
            label="Rate line"
            name="buyingRateLineId"
            required
            error={errors.buyingRateLineId}
            placeholder={!cardId ? 'Choose a card first' : card.isPending ? 'Loading…' : 'Choose…'}
            hint={
              cardId && !card.isPending && !rateLines.length ? 'No active line for this service.' : undefined
            }
            options={rateLines.map((l) => ({
              value: l.id,
              label: `${l.serviceCode ?? ''} ${l.unitRate} per ${l.unitOfMeasure}`.trim(),
            }))}
            value={typeof value.buyingRateLineId === 'string' ? value.buyingRateLineId : ''}
            onChange={(e) => pickRateLine(e.target.value)}
          />
        </>
      ) : null}
      {fields.map((f) => (
        <OpsFieldInput
          key={f.name}
          r={{ lookups: LOOKUPS }}
          f={{
            ...f,
            mustFill: f.mustFill || ['orderedQuantity', 'unitOfMeasure', 'manualCostReason'].includes(f.name),
          }}
          value={value[f.name] ?? ''}
          error={errors[f.name]}
          hint={f.name === 'vatCode' ? 'Same VAT code as the order, or blank.' : undefined}
          onChange={(val) => set({ [f.name]: val })}
        />
      ))}
    </div>
  );
}
