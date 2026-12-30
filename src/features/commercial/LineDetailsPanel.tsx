import type { ReactNode } from 'react';
import { SelectField, TextField } from '@/shared/ui/Field';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { WAREHOUSE } from '@/features/ops-warehouse/wh-api';
import type { Row } from '@/features/ops-shared/ops-ui';
import { COM, money, useComGet } from './commercial-api';
import { DISCOUNT_TYPE_OPTIONS } from './DiscountUi';
import { LineCostSection } from './LineCostSection';
import { CHARGE_KINDS, chargeKindLabel } from './proposal-api';
import { suggestionSourceLabel, type DiscountSuggestion } from './discounts';
import { costChanged, type LineDetails } from './doc-full-save';
import { COST_SOURCE_LABEL } from './line-cost-save';

/**
 * R3-COM: "Line details" under a line of the full edit screen — what the per-line dialog on the quotation
 * page used to change, now saved with the document's one Save (UpdateQuotationFullLineRequest /
 * UpdateSalesOrderFullLineRequest): line discount (and the customer's default discount, BE-151), charge
 * type and wording (BE-136, quotations), project/site (BE-186), planned vendor and estimated cost
 * (BE-129/130/132; the cost only when the server shows cost, a typed cost only with cost management).
 */
export function LineDetailsPanel({
  n,
  i,
  value,
  onChange,
  saved,
  customerId,
  currency,
  date,
  serviceId,
  uom,
  quantity,
  unpriced,
  charge,
  cost,
  error,
}: {
  n: number;
  /** Index of the line in the grid (validation scope `lines.<i>`). */
  i: number;
  value: LineDetails;
  onChange: (d: LineDetails) => void;
  /** The line is saved (it has a saved cost to keep, and saved values that cannot be cleared). */
  saved: boolean;
  customerId: string;
  currency: string;
  date: string;
  serviceId: string;
  uom: string;
  quantity?: number;
  unpriced: boolean;
  /** Offer charge type, wording, minimum and period (quotations). */
  charge: boolean;
  cost: { visible: boolean; manual: boolean; hasSaved: boolean };
  error: (field: string) => string | undefined;
}) {
  const set = (p: Partial<LineDetails>) => onChange({ ...value, ...p });
  const sugg = useComGet<DiscountSuggestion>(
    `${COM}/customers/${encodeURIComponent(customerId)}/discount-suggestion`,
    !!customerId,
  );
  const suggestion = sugg.data?.hasSuggestion || sugg.data?.hasConflict ? sugg.data : undefined;
  const projects = useComGet<{ items: Row[] }>(
    `${COM}/projects?customerId=${encodeURIComponent(customerId)}&page=1&pageSize=100`,
    !!customerId,
  );
  const field = (name: string, node: ReactNode) => <div data-field-name={name}>{node}</div>;
  return (
    <div role="group" aria-label={`Line ${n} details`} data-field-scope={`lines.${i}`} className="space-y-4">
      {unpriced ? null : (
        <fieldset className="space-y-2">
          <legend className="text-body-s font-semibold">Discount</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField
              label="Discount as"
              value={value.discountType}
              onChange={(e) => set({ discountType: e.target.value })}
              options={DISCOUNT_TYPE_OPTIONS}
            />
            {field(
              'discountValue',
              <TextField
                label={value.discountType === 'Percent' ? 'Line discount (%)' : `Line discount (${currency})`}
                inputMode="decimal"
                value={value.discountValue}
                error={error('discountValue')}
                onChange={(e) => set({ discountValue: e.target.value })}
                hint="Leave empty for no discount. The server works out the net amount."
              />,
            )}
          </div>
          {suggestion && !value.discountValue.trim() ? (
            suggestion.hasConflict ? (
              <div className="space-y-1 text-body-s" role="group" aria-label={`Default discount line ${n}`}>
                <p>The customer and its category have different default discounts. Apply one?</p>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`default-discount-${n}`}
                    checked={!value.useDefault}
                    onChange={() => set({ useDefault: '' })}
                  />{' '}
                  No default discount
                </label>
                {suggestion.choices.map((c) => (
                  <label key={c.source} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`default-discount-${n}`}
                      checked={value.useDefault === c.source}
                      onChange={() => set({ useDefault: c.source })}
                    />{' '}
                    {c.discountPercent}% — {suggestionSourceLabel(c.source)}
                  </label>
                ))}
              </div>
            ) : (
              <label className="flex items-center gap-2 text-body-s">
                <input
                  type="checkbox"
                  checked={!!value.useDefault}
                  onChange={(e) =>
                    set({ useDefault: e.target.checked ? (suggestion.suggestedSource ?? 'Customer') : '' })
                  }
                />
                Apply the {suggestionSourceLabel(suggestion.suggestedSource)} discount of{' '}
                {String(suggestion.suggestedDiscountPercent)}%
              </label>
            )
          ) : null}
        </fieldset>
      )}
      {charge ? (
        <fieldset className="space-y-2">
          <legend className="text-body-s font-semibold">How the charge is shown</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SelectField
              label="Charge type"
              value={value.chargeKind}
              onChange={(e) => set({ chargeKind: e.target.value })}
              options={[
                { value: '', label: 'Not set' },
                ...CHARGE_KINDS.map((k) => ({ value: k, label: chargeKindLabel(k) })),
              ]}
            />
            <TextField
              label="Rate shown as"
              value={value.rateDisplayText}
              placeholder={`e.g. ${currency} 50 / pallet / month`}
              onChange={(e) => set({ rateDisplayText: e.target.value })}
            />
            {field(
              'minimumCharge',
              <TextField
                label={`Minimum charge (${currency})`}
                inputMode="decimal"
                value={value.minimumCharge}
                error={error('minimumCharge')}
                onChange={(e) => set({ minimumCharge: e.target.value })}
              />,
            )}
            <TextField
              label="Charging period"
              value={value.chargingPeriod}
              placeholder="e.g. Monthly"
              onChange={(e) => set({ chargingPeriod: e.target.value })}
            />
          </div>
          <p className="text-caption text-fg-muted">
            Wording for the customer only; the amount is still worked out from the price and quantity.
          </p>
        </fieldset>
      ) : null}
      <fieldset className="space-y-2">
        <legend className="text-body-s font-semibold">Project and site</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            'customerProjectId',
            <SelectField
              label="Customer project"
              value={value.projectId}
              error={error('customerProjectId')}
              onChange={(e) => set({ projectId: e.target.value })}
              options={[
                { value: '', label: 'No project (general rates)' },
                ...(projects.data?.items ?? [])
                  .filter(
                    (p) => !['Cancelled', 'Closed'].includes(String(p.status)) || p.id === value.projectId,
                  )
                  .map((p) => ({
                    value: String(p.id),
                    label: `${String(p.projectCode)} · ${String(p.projectName)}`,
                  })),
              ]}
            />,
          )}
          {field(
            'warehouseId',
            <LookupPick
              label="Site"
              spec={WAREHOUSE}
              value={value.siteId}
              error={error('warehouseId')}
              onChange={(v) => set({ siteId: v })}
              hint="Project or site rates apply only when chosen here; the agreed rate is looked up again."
            />,
          )}
        </div>
      </fieldset>
      <div data-field-name="estimatedUnitCost">
        <LineCostSection
          value={value.cost}
          onChange={(c) => set({ cost: c })}
          visible={cost.visible}
          manual={cost.manual}
          hasSaved={cost.hasSaved}
          serviceId={serviceId}
          uom={uom}
          currency={currency}
          date={date}
          quantity={quantity}
        />
        {error('plannedVendorId') ? (
          <p className="mt-1 text-caption font-medium text-danger">{error('plannedVendorId')}</p>
        ) : null}
        {error('estimatedUnitCost') ? (
          <p className="mt-1 text-caption font-medium text-danger">{error('estimatedUnitCost')}</p>
        ) : null}
      </div>
      {saved ? null : (
        <p className="text-caption text-fg-muted">
          A new line with no cost chosen gets the service&apos;s standard cost or vendor rate from the server.
        </p>
      )}
    </div>
  );
}

/** The short text next to "Line details" while it is closed. */
export function detailsSummary(d: LineDetails | undefined, currency: string): string {
  if (!d) return '';
  const parts: string[] = [];
  if (d.discountValue.trim() && Number(d.discountValue) > 0)
    parts.push(
      d.discountType === 'Percent'
        ? `Discount ${d.discountValue}%`
        : `Discount ${money(Number(d.discountValue), currency)}`,
    );
  else if (d.useDefault) parts.push('Default discount');
  if (d.chargeKind) parts.push(chargeKindLabel(d.chargeKind));
  if (d.rateDisplayText.trim()) parts.push(d.rateDisplayText.trim());
  if (d.minimumCharge.trim()) parts.push(`Min. ${money(Number(d.minimumCharge), currency)}`);
  if (d.chargingPeriod.trim()) parts.push(d.chargingPeriod.trim());
  if (d.projectId || d.siteId) parts.push('Project/site set');
  if (costChanged(d)) parts.push(`Cost: ${COST_SOURCE_LABEL[d.cost.source] ?? d.cost.source}`);
  return parts.join(' · ');
}
