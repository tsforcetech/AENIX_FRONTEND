import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import { contractFields, initialValues, toRequestBody, type FormValues } from '@/shared/contract/schema';
import { SelectField } from '@/shared/ui/Field';
import { PickField } from '@/features/master-data/master-ui';
import { OpsFieldInput, opsValidate } from '@/features/ops-shared/fields';
import type { PagedResult } from '@/features/master-data/master-api';
import type { LookupSpec } from '@/features/master-data/registry';

/**
 * Service line editor for CreateJobServiceLineRequest (contract). Pricing follows the server's
 * rate-source rules (CommercialService.cs L90–L200):
 *   StandardServicePrice — the price must equal the service's standard selling price (prefilled)
 *   Manual               — needs operations.job.manual_price and a reason
 *   UnpricedDraft        — price 0 and isUnpriced = true
 * Rate-card sources (SellingNegotiated/PriceList) need the pricing screens (FE-INT-02-B pricing).
 */
export const RATE_SOURCES = ['StandardServicePrice', 'Manual', 'UnpricedDraft'] as const;

export const LINE_SCHEMA = 'CreateJobServiceLineRequest';
const SHOWN = [
  'description',
  'orderedQuantity',
  'unitOfMeasure',
  'unitSellingPrice',
  'manualPriceReason',
  'scheduledStartUtc',
  'scheduledEndUtc',
  'pickupLocation',
  'deliveryLocation',
  'remarks',
];
const LOOKUPS: Record<string, LookupSpec> = { unitOfMeasure: { resource: 'uoms', value: 'code' } };

interface ServiceRow {
  id: string;
  code: string;
  name: string;
  uomCode: string;
  standardSellingPrice: string | number | null;
  status: string;
}

export function emptyLine(): FormValues {
  return { ...initialValues(contractFields(LINE_SCHEMA)), rateSourceType: 'StandardServicePrice' };
}

export function validateLine(v: FormValues): Record<string, string> {
  const fields = contractFields(LINE_SCHEMA).filter((f) => SHOWN.includes(f.name) || f.name === 'serviceId');
  const errs = opsValidate(fields, v);
  if (!v.serviceId) errs.serviceId = 'Choose a service';
  if (!String(v.orderedQuantity ?? '').trim()) errs.orderedQuantity = 'Enter ordered quantity';
  else if (Number(v.orderedQuantity) <= 0) errs.orderedQuantity = 'Quantity must be more than zero';
  if (!String(v.unitOfMeasure ?? '').trim()) errs.unitOfMeasure = 'Enter unit of measure';
  if (v.rateSourceType === 'Manual' && !String(v.manualPriceReason ?? '').trim())
    errs.manualPriceReason = 'A manual price needs a reason';
  if (v.rateSourceType !== 'UnpricedDraft' && !String(v.unitSellingPrice ?? '').trim())
    errs.unitSellingPrice = 'Enter unit selling price';
  return errs;
}

/** Request body for one line: unpriced lines send price 0 and isUnpriced; currency follows the job. */
export function lineBody(v: FormValues): Record<string, unknown> {
  const unpriced = v.rateSourceType === 'UnpricedDraft';
  return toRequestBody(contractFields(LINE_SCHEMA), v, {
    currency: null,
    isUnpriced: unpriced,
    ...(unpriced ? { unitSellingPrice: '0', manualPriceReason: null } : {}),
    ...(v.rateSourceType !== 'Manual' ? { manualPriceReason: null } : {}),
  });
}

export function JobLineFields({
  value,
  errors,
  onChange,
}: {
  value: FormValues;
  errors: Record<string, string>;
  onChange: (v: FormValues) => void;
}) {
  const services = useQuery({
    queryKey: ['master', 'services', 'job-line'],
    staleTime: 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api.get<PagedResult<ServiceRow>>('/api/v1/master/services?status=Active&page=1&pageSize=100', {
        signal,
      }),
  });
  const rows = services.data?.items ?? [];
  const set = (patch: FormValues) => onChange({ ...value, ...patch });
  const pickService = (id: string) => {
    const s = rows.find((r) => r.id === id);
    const patch: FormValues = { serviceId: id };
    if (s) {
      if (!value.unitOfMeasure) patch.unitOfMeasure = s.uomCode;
      if (value.rateSourceType === 'StandardServicePrice' && s.standardSellingPrice != null)
        patch.unitSellingPrice = String(s.standardSellingPrice);
    }
    set(patch);
  };
  const pickSource = (src: string) => {
    const s = rows.find((r) => r.id === value.serviceId);
    const patch: FormValues = { rateSourceType: src };
    if (src === 'UnpricedDraft') patch.unitSellingPrice = '0';
    if (src === 'StandardServicePrice' && s?.standardSellingPrice != null)
      patch.unitSellingPrice = String(s.standardSellingPrice);
    set(patch);
  };
  const fields = contractFields(LINE_SCHEMA).filter(
    (f) =>
      SHOWN.includes(f.name) &&
      !(f.name === 'manualPriceReason' && value.rateSourceType !== 'Manual') &&
      !(f.name === 'unitSellingPrice' && value.rateSourceType === 'UnpricedDraft'),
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
        label="Price source"
        name="rateSourceType"
        required
        options={RATE_SOURCES.map((s) => ({
          value: s,
          label:
            s === 'StandardServicePrice'
              ? 'Standard service price'
              : s === 'Manual'
                ? 'Manual price (needs approval right)'
                : 'Unpriced draft',
        }))}
        value={String(value.rateSourceType ?? 'StandardServicePrice')}
        onChange={(e) => pickSource(e.target.value)}
      />
      {fields.map((f) => (
        <OpsFieldInput
          key={f.name}
          r={{ lookups: LOOKUPS }}
          f={{ ...f, mustFill: f.mustFill || ['orderedQuantity', 'unitOfMeasure'].includes(f.name) }}
          value={value[f.name] ?? ''}
          error={errors[f.name]}
          onChange={(val) => set({ [f.name]: val })}
        />
      ))}
    </div>
  );
}
