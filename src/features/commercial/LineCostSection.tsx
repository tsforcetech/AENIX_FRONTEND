import clsx from 'clsx';
import { Lock } from 'lucide-react';
import { useId, useState } from 'react';
import { useSession } from '@/shared/auth/session';
import { rateLookupTypes } from '@/features/pricing-rates/rate-lookup-access';
import { Button } from '@/shared/ui/Button';
import { SelectField, TextField } from '@/shared/ui/Field';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { VENDOR } from '@/features/ops-warehouse/wh-api';
import { money, useComWrite } from './commercial-api';
import {
  COST_SOURCE_LABEL,
  buyingLookupBody,
  marginText,
  type BuyingCandidate,
  type CostChoice,
  type CostSource,
} from './line-cost-save';

/**
 * Planned vendor and saved estimated cost inside the line dialog (BE-129/130/132). The vendor is always
 * offered; the cost only when the server shows cost to this user (`visible`, from costVisible). A typed cost
 * needs a cost-manage permission (`manual`).
 */
export function LineCostSection({
  value,
  onChange,
  visible,
  manual,
  hasSaved,
  serviceId,
  uom,
  currency,
  date,
  quantity,
}: {
  value: CostChoice;
  onChange: (c: CostChoice) => void;
  visible: boolean;
  manual: boolean;
  hasSaved: boolean;
  serviceId: string;
  uom: string;
  currency: string;
  date: string;
  quantity?: number;
}) {
  const find = useComWrite();
  const radioName = useId();
  const [cands, setCands] = useState<BuyingCandidate[]>();
  const set = (p: Partial<CostChoice>) => onChange({ ...value, ...p });
  // The buying-rate lookup needs pricing.buying_rate.view itself; project/job cost view alone is refused.
  const canFindBuying = rateLookupTypes(useSession().principal).includes('Buying');
  const options: { value: CostSource; label: string }[] = [
    { value: hasSaved ? 'keep' : '', label: hasSaved ? 'Keep the saved cost' : 'No cost yet' },
    ...(canFindBuying ? [{ value: 'BuyingRate' as const, label: 'Vendor rate' }] : []),
    { value: 'StandardCost', label: 'Standard cost of the service' },
    ...(manual ? [{ value: 'Manual' as const, label: 'Type the cost' }] : []),
  ];
  return (
    <fieldset className="space-y-3">
      <legend className="flex items-center gap-1.5 text-body-s font-semibold">
        <Lock aria-hidden="true" className="size-3.5 text-fg-muted" /> Vendor and cost (internal)
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <LookupPick
          label="Planned vendor"
          spec={VENDOR}
          value={value.vendorId}
          onChange={(v) => {
            setCands(undefined);
            set({ vendorId: v, pick: undefined });
          }}
          hint="Left empty on a new line, the service's default vendor is used."
        />
        {visible ? (
          <SelectField
            label="Estimated cost from"
            value={value.source}
            onChange={(e) => set({ source: e.target.value as CostSource, pick: undefined })}
            options={options}
          />
        ) : null}
      </div>
      {visible && value.source === 'BuyingRate' && canFindBuying ? (
        <div className="space-y-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!serviceId || !uom || find.isPending}
            onClick={() =>
              find.mutate(
                {
                  method: 'post',
                  path: '/api/v1/pricing/rate-lookup',
                  body: buyingLookupBody({
                    serviceId,
                    vendorId: value.vendorId,
                    currency,
                    uom,
                    date,
                    quantity,
                  }),
                },
                {
                  onSuccess: (r) => {
                    const list = ((r as { candidates?: BuyingCandidate[] }).candidates ?? []).slice();
                    setCands(list);
                    if (list.length === 1) set({ pick: list[0] });
                  },
                },
              )
            }
          >
            {find.isPending ? 'Finding…' : 'Find vendor rate'}
          </Button>
          {find.error ? <ErrorNote error={find.error} /> : null}
          {cands && !cands.length ? (
            <p role="status" className="text-body-s text-fg-muted">
              No active vendor rate for this service and unit.
            </p>
          ) : null}
          {cands && cands.length ? (
            <ul className="space-y-1 text-body-s" aria-label="Vendor rates">
              {cands.map((c) => (
                <li key={c.rateLineId}>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`vendor-rate-${radioName}`}
                      checked={value.pick?.rateLineId === c.rateLineId}
                      onChange={() => set({ pick: c })}
                    />
                    {c.vendorName ?? c.vendorCode ?? 'Vendor'} · {money(c.unitRate, c.currency)} /{' '}
                    {c.unitOfMeasure ?? uom}
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {visible && value.source === 'Manual' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={`Unit cost (${currency})`}
            required
            inputMode="decimal"
            value={value.manualCost}
            onChange={(e) => set({ manualCost: e.target.value })}
          />
          <TextField
            label="Reason for the typed cost"
            required
            value={value.reason}
            onChange={(e) => set({ reason: e.target.value })}
          />
        </div>
      ) : null}
    </fieldset>
  );
}

/** Server cost and margin of one saved line (only when costVisible is true). */
export function LineCostCell({
  l,
  currency,
}: {
  l: {
    plannedVendorName?: string | null;
    estimatedTotalCost?: number | null;
    costCurrency?: string | null;
    costSourceType?: string | null;
    estimatedProfit?: number | null;
    estimatedProfitMarginPercent?: number | null;
  };
  currency: string;
}) {
  const m = marginText(l.estimatedProfit, l.estimatedProfitMarginPercent);
  return (
    <span className="block text-caption leading-snug">
      {l.estimatedTotalCost != null ? (
        <span className="block">
          Cost {money(l.estimatedTotalCost, l.costCurrency ?? currency)}
          {l.costSourceType ? (
            <span className="text-fg-muted">
              {' '}
              · {COST_SOURCE_LABEL[l.costSourceType] ?? l.costSourceType}
            </span>
          ) : null}
        </span>
      ) : (
        <span className="block text-fg-muted">No cost saved</span>
      )}
      {m ? (
        <span
          className={clsx(
            'block font-medium',
            Number(l.estimatedProfit) < 0 ? 'text-danger' : 'text-success',
          )}
        >
          {m}
        </span>
      ) : null}
    </span>
  );
}

/** Document cost & margin from the server (totalEstimatedCost, estimatedProfit, margin %). */
export function ServerCostPanel({
  d,
}: {
  d: {
    currency: string;
    totalEstimatedCost?: number | null;
    estimatedProfit?: number | null;
    estimatedProfitMarginPercent?: number | null;
  };
}) {
  const loss = Number(d.estimatedProfit ?? 0) < 0;
  return (
    <section
      aria-label="Cost and margin (internal)"
      className="ml-auto w-full max-w-sm rounded-xl border border-dashed border-border px-5 py-4 text-body-s"
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <Lock aria-hidden="true" className="size-3.5 text-fg-muted" /> Cost &amp; margin
      </p>
      <p className="text-caption text-fg-muted">Saved estimate, worked out by the server · not printed</p>
      <dl className="mt-3 space-y-1.5">
        <div className="flex justify-between">
          <dt className="text-fg-muted">Estimated cost</dt>
          <dd>{d.totalEstimatedCost == null ? '—' : money(d.totalEstimatedCost, d.currency)}</dd>
        </div>
        <div
          className={clsx(
            'flex justify-between border-t border-border pt-1.5 font-semibold',
            loss ? 'text-danger' : 'text-success',
          )}
        >
          <dt>{loss ? 'Estimated loss' : 'Estimated margin'}</dt>
          <dd>
            {d.estimatedProfit == null
              ? '—'
              : `${money(Math.abs(Number(d.estimatedProfit)), d.currency)}${
                  d.estimatedProfitMarginPercent == null
                    ? ''
                    : ` · ${Number(d.estimatedProfitMarginPercent).toFixed(1)}%`
                }`}
          </dd>
        </div>
      </dl>
    </section>
  );
}
