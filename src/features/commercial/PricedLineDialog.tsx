import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { TextField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { d, type Row, type WriteVars } from '@/features/ops-shared/ops-ui';
import {
  COM,
  SERVICE,
  UOM,
  money,
  today,
  useComGet,
  useComWrite,
  words,
  type RatePick,
} from './commercial-api';
import { SelectField } from '@/shared/ui/Field';
import { DISCOUNT_TYPE_OPTIONS } from './DiscountUi';
import { LineCostSection } from './LineCostSection';
import { WAREHOUSE } from '@/features/ops-warehouse/wh-api';
import { costFields, costProblem, type CostChoice } from './line-cost-save';
import { discountFields, discountProblem, suggestionSourceLabel, type DiscountSuggestion } from './discounts';

export interface PricedLine {
  serviceId: string;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  /** unitSellingPrice, rateSourceType, rateCard/Line/Version, isUnpriced, manualPriceReason. */
  pricing: Record<string, unknown>;
  /** Line discount (BE-144) and the confirmed customer default discount (BE-151), when offered. */
  extra?: Record<string, unknown>;
}

/**
 * A quotation or sales-order line priced from the agreed rate found by POST /quotations/select-rate
 * (CE:633-653, permission commercial.quotation.view). Agreed rates need no reason; a manual price needs
 * the manual-price permission and a reason; "Price later" adds it unpriced (blocked at submit/confirm).
 */
export function PricedLineDialog({
  customerId,
  currency,
  effectiveDate,
  manual,
  rateLookup,
  later = true,
  onClose,
  write,
  submit,
  initial,
  discount,
  cost,
  scope,
}: {
  customerId: string;
  currency: string;
  effectiveDate?: string | null;
  manual: boolean;
  rateLookup: boolean;
  /** Offer "Price later" (unpriced draft line). Contracts need an agreed price, so they turn it off. */
  later?: boolean;
  onClose: () => void;
  write: ReturnType<typeof useComWrite>;
  submit: (l: PricedLine) => WriteVars;
  /** Editing a saved line (quotations, FE-INT-08): prefilled; "Keep the current price" resends its pricing. */
  initial?: PricedLine & { label: string };
  /**
   * Offer a line discount (BE-144; quotation lines). `suggest`: look up the customer's default discount
   * (GET /commercial/customers/{id}/discount-suggestion, BE-151) and offer it — never applied silently.
   */
  discount?: { type?: string | null; value?: number | string | null; suggest?: boolean };
  /**
   * Planned vendor and saved estimated cost (BE-129/130/132). `visible` comes from the document's
   * costVisible (false/null: cost is hidden, never zero); `manual` = may type a cost.
   */
  cost?: { visible: boolean; manual: boolean; vendorId?: string | null; hasCost?: boolean };
  /**
   * BE-186: project / site the line is for (defaults from the line or the document). Sent to the rate
   * lookup and on the line; project- or site-specific rates only match when they are given.
   */
  scope?: { projectId?: string | null; warehouseId?: string | null };
}) {
  const find = useComWrite();
  const serviceNames = useNames(SERVICE);
  const toast = useToast();
  const initPricing = initial?.pricing;
  const initUnpriced = !!initPricing?.isUnpriced || initPricing?.rateSourceType === 'UnpricedDraft';
  const initManual = initPricing?.rateSourceType === 'Manual';
  const [serviceId, setServiceId] = useState(initial?.serviceId ?? '');
  const [uom, setUom] = useState(initial?.unitOfMeasure ?? '');
  const [quantity, setQuantity] = useState(initial ? String(initial.quantity) : '1');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [found, setFound] = useState<RatePick>();
  const [pick, setPick] = useState<Row>();
  const canKeep = !!initial && !initUnpriced && (!initManual || manual);
  const [mode, setMode] = useState<'keep' | 'rate' | 'manual' | 'later'>(
    canKeep ? 'keep' : rateLookup || !later ? 'rate' : manual ? 'manual' : 'later',
  );
  const [manualPrice, setManualPrice] = useState(
    initManual && initPricing ? String(initPricing.unitSellingPrice ?? '') : '',
  );
  const [reason, setReason] = useState(initManual ? String(initPricing?.manualPriceReason ?? '') : '');
  const [problem, setProblem] = useState<string>();
  const [discType, setDiscType] = useState(discount?.type ?? 'Percent');
  const [discValue, setDiscValue] = useState(
    discount?.value != null && Number(discount.value) > 0 ? String(discount.value) : '',
  );
  const sugg = useComGet<DiscountSuggestion>(
    `${COM}/customers/${encodeURIComponent(customerId)}/discount-suggestion`,
    !!discount?.suggest && !!customerId,
  );
  const suggestion = sugg.data?.hasSuggestion || sugg.data?.hasConflict ? sugg.data : undefined;
  const [useDefault, setUseDefault] = useState('');
  const [projectId, setProjectId] = useState(scope?.projectId ?? '');
  const [siteId, setSiteId] = useState(scope?.warehouseId ?? '');
  const projects = useComGet<{ items: Row[] }>(
    `${COM}/projects?customerId=${encodeURIComponent(customerId)}&page=1&pageSize=100`,
    !!scope && !!customerId,
  );
  const [costChoice, setCostChoice] = useState<CostChoice>({
    vendorId: cost?.vendorId ?? '',
    source: cost?.hasCost ? 'keep' : '',
    manualCost: '',
    reason: '',
  });
  const close = () => {
    write.reset();
    find.reset();
    onClose();
  };
  // The current price only fits the same service and unit.
  const keepNow = canKeep && serviceId === initial?.serviceId && uom === initial?.unitOfMeasure;
  const candidates = found?.candidates ?? [];
  const chosen: Row | undefined =
    pick ??
    (found?.isMatch
      ? {
          rateSourceType: found.rateSourceType,
          rateCardId: found.rateCardId,
          rateLineId: found.rateLineId,
          rateVersion: found.rateVersion,
          unitRate: found.unitRate,
        }
      : undefined);
  return (
    <Dialog
      open
      onClose={close}
      title={initial ? initial.label : 'Add a line'}
      description={
        initial
          ? 'Change the details or the price. The quotation total is worked out again.'
          : 'Pick the service; the agreed rate is looked up for you.'
      }
      size="lg"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setProblem(undefined);
          if (!serviceId || !uom) return setProblem('Choose the service and the unit.');
          if (!(Number(quantity) > 0)) return setProblem('Quantity must be more than zero.');
          if (!description.trim()) return setProblem('Enter a description for the customer.');
          let pricing: Record<string, unknown>;
          if (mode === 'keep') {
            if (!keepNow || !initPricing)
              return setProblem('The service or unit changed. Find the rate or price it another way.');
            pricing = { ...initPricing };
          } else if (mode === 'rate') {
            if (!chosen) return setProblem('Find the rate and choose one, or price it another way.');
            pricing = {
              unitSellingPrice: Number(chosen.unitRate),
              rateSourceType: chosen.rateSourceType,
              rateCardId: chosen.rateCardId,
              rateLineId: chosen.rateLineId,
              rateVersion: chosen.rateVersion,
              isUnpriced: false,
              manualPriceReason: null,
            };
          } else if (mode === 'manual') {
            // BE-153: a manual price over an agreed rate needs an approved price override.
            if (found && (found.isMatch || candidates.length))
              return setProblem(
                'The customer has an agreed rate for this service. Use it — a different price needs an approved price override.',
              );
            if (!(Number(manualPrice) >= 0) || manualPrice.trim() === '')
              return setProblem('Enter the price.');
            if (!reason.trim()) return setProblem('Give the reason for a manual price.');
            pricing = {
              unitSellingPrice: Number(manualPrice),
              rateSourceType: 'Manual',
              rateCardId: null,
              rateLineId: null,
              rateVersion: null,
              isUnpriced: false,
              manualPriceReason: reason.trim(),
            };
          } else {
            pricing = {
              unitSellingPrice: 0,
              rateSourceType: 'UnpricedDraft',
              rateCardId: null,
              rateLineId: null,
              rateVersion: null,
              isUnpriced: true,
              manualPriceReason: null,
            };
          }
          let extra: Record<string, unknown> | undefined;
          if (discount) {
            const unpricedLine = mode === 'later';
            const dp = unpricedLine ? undefined : discountProblem(discType, discValue);
            if (dp) return setProblem(dp);
            extra = unpricedLine ? discountFields('', '') : discountFields(discType, discValue);
            // BE-151: the default is applied only when the user ticks it, and only without a typed discount.
            if (!unpricedLine && useDefault && !extra.discountType)
              extra = { ...extra, applyDefaultDiscount: true, defaultDiscountSource: useDefault };
          }
          if (scope) extra = { ...extra, customerProjectId: projectId || null, warehouseId: siteId || null };
          if (cost) {
            const cp = cost.visible ? costProblem(costChoice) : undefined;
            if (cp) return setProblem(cp);
            extra = {
              ...extra,
              ...(costChoice.source === 'keep' || !cost.visible
                ? { plannedVendorId: costChoice.vendorId || null }
                : costFields(costChoice, currency)),
            };
          }
          write.mutate(
            submit({
              serviceId,
              description: description.trim(),
              quantity: Number(quantity),
              unitOfMeasure: uom,
              pricing,
              extra,
            }),
            {
              onSuccess: () => {
                toast({ title: initial ? 'Line saved' : 'Line added' });
                close();
              },
            },
          );
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <LookupPick
            label="Service"
            spec={SERVICE}
            required
            value={serviceId}
            onChange={(v) => {
              setServiceId(v);
              // Suggest the service name as the customer-facing description; the user can change it.
              if (!description.trim() && serviceNames[v])
                setDescription(serviceNames[v].replace(/^[^·]*·\s*/, ''));
              setFound(undefined);
              setPick(undefined);
              if (mode === 'keep') setMode('rate');
            }}
          />
          <TextField
            label="Quantity"
            required
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <LookupPick
            label="Unit"
            spec={UOM}
            required
            value={uom}
            onChange={(v) => {
              setUom(v);
              setFound(undefined);
              setPick(undefined);
              if (mode === 'keep') setMode('rate');
            }}
          />
          <div className="sm:col-span-3">
            <TextField
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              hint="Shown to the customer."
            />
          </div>
          {scope ? (
            <>
              <SelectField
                label="Customer project"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setFound(undefined);
                  setPick(undefined);
                }}
                options={[
                  { value: '', label: 'No project (general rates)' },
                  ...(projects.data?.items ?? [])
                    .filter((p) => !['Cancelled', 'Closed'].includes(String(p.status)))
                    .map((p) => ({
                      value: String(p.id),
                      label: `${String(p.projectCode)} · ${String(p.projectName)}`,
                    })),
                ]}
              />
              <LookupPick
                label="Site"
                spec={WAREHOUSE}
                value={siteId}
                onChange={(v) => {
                  setSiteId(v);
                  setFound(undefined);
                  setPick(undefined);
                }}
                hint="Project or site rates apply only when chosen here."
              />
            </>
          ) : null}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-body-s font-semibold">Price</legend>
          <div className="flex flex-wrap gap-4 text-body-s">
            {keepNow ? (
              <label className="flex items-center gap-2">
                <input type="radio" name="mode" checked={mode === 'keep'} onChange={() => setMode('keep')} />{' '}
                Keep the current price ({money(initPricing?.unitSellingPrice, currency)})
              </label>
            ) : null}
            <label className="flex items-center gap-2">
              <input type="radio" name="mode" checked={mode === 'rate'} onChange={() => setMode('rate')} />{' '}
              Agreed rate
            </label>
            {manual ? (
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'manual'}
                  onChange={() => setMode('manual')}
                />{' '}
                Manual price
              </label>
            ) : null}
            {later ? (
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'later'}
                  onChange={() => setMode('later')}
                />{' '}
                Price later
              </label>
            ) : null}
          </div>
        </fieldset>
        {mode === 'rate' ? (
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!serviceId || !uom || find.isPending}
              onClick={() => {
                setPick(undefined);
                find.mutate(
                  {
                    method: 'post',
                    path: `${COM}/quotations/select-rate`,
                    body: {
                      customerId,
                      serviceId,
                      currency,
                      unitOfMeasure: uom,
                      effectiveDate: effectiveDate || today(),
                      selectedRateCardId: null,
                      selectedRateLineId: null,
                      selectedRateVersion: null,
                      quantity: Number(quantity) || null,
                      ...(scope ? { customerProjectId: projectId || null, warehouseId: siteId || null } : {}),
                    },
                  },
                  { onSuccess: (r) => setFound(r as unknown as RatePick) },
                );
              }}
            >
              {find.isPending ? 'Finding…' : 'Find rate'}
            </Button>
            {find.error ? <ErrorNote error={find.error} /> : null}
            {found?.isMatch ? (
              <p role="status" className="text-body-s">
                <Badge tone="success">Rate found</Badge> {money(found.unitRate, found.currency ?? currency)}{' '}
                per {d(found.unitOfMeasure ?? uom)} from {words(found.rateSourceType)}
              </p>
            ) : found ? (
              <div role="status" className="space-y-2 text-body-s">
                <p>
                  <Badge tone={candidates.length ? 'warning' : 'danger'}>
                    {candidates.length ? 'Choose a rate' : 'No agreed rate'}
                  </Badge>{' '}
                  {d(found.errorMessage)}
                </p>
                {candidates.length ? (
                  <ul className="space-y-1">
                    {candidates.map((c) => (
                      <li key={String(c.rateLineId)}>
                        <label className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="candidate"
                            checked={pick?.rateLineId === c.rateLineId}
                            onChange={() => setPick(c)}
                          />
                          {d(c.rateCardCode)} · {money(c.unitRate, c.currency)} / {d(c.unitOfMeasure)} ·{' '}
                          {words(c.rateSourceType)}
                          {c.customerProjectId
                            ? ` · project ${d(c.customerProjectCode ?? c.customerProjectName)}`
                            : ''}
                          {c.warehouseId ? ` · site ${d(c.warehouseCode ?? c.warehouseName)}` : ''}
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {mode === 'manual' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={`Price (${currency})`}
              required
              inputMode="decimal"
              value={manualPrice}
              onChange={(e) => setManualPrice(e.target.value)}
            />
            <TextField
              label="Reason for manual price"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              hint="Only where the customer has no agreed rate for this service."
            />
          </div>
        ) : null}
        {mode === 'later' ? (
          <p className="text-body-s text-fg-muted">
            The line is added without a price. The document cannot be submitted or confirmed until every line
            has a price.
          </p>
        ) : null}
        {discount && mode !== 'later' ? (
          <fieldset className="space-y-2">
            <legend className="text-body-s font-semibold">Discount</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Discount as"
                value={discType}
                onChange={(e) => setDiscType(e.target.value)}
                options={DISCOUNT_TYPE_OPTIONS}
              />
              <TextField
                label={discType === 'Percent' ? 'Line discount (%)' : `Line discount (${currency})`}
                inputMode="decimal"
                value={discValue}
                onChange={(e) => setDiscValue(e.target.value)}
                hint="Leave empty for no discount. The server works out the net amount."
              />
            </div>
            {suggestion && !discValue.trim() ? (
              suggestion.hasConflict ? (
                <div className="space-y-1 text-body-s" role="group" aria-label="Default discount">
                  <p>The customer and its category have different default discounts. Apply one?</p>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="default-discount"
                      checked={!useDefault}
                      onChange={() => setUseDefault('')}
                    />{' '}
                    No default discount
                  </label>
                  {suggestion.choices.map((c) => (
                    <label key={c.source} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="default-discount"
                        checked={useDefault === c.source}
                        onChange={() => setUseDefault(c.source)}
                      />{' '}
                      {c.discountPercent}% — {suggestionSourceLabel(c.source)}
                    </label>
                  ))}
                </div>
              ) : (
                <label className="flex items-center gap-2 text-body-s">
                  <input
                    type="checkbox"
                    checked={!!useDefault}
                    onChange={(e) =>
                      setUseDefault(e.target.checked ? (suggestion.suggestedSource ?? 'Customer') : '')
                    }
                  />
                  Apply the {suggestionSourceLabel(suggestion.suggestedSource)} discount of{' '}
                  {String(suggestion.suggestedDiscountPercent)}%
                </label>
              )
            ) : null}
          </fieldset>
        ) : null}
        {cost ? (
          <LineCostSection
            value={costChoice}
            onChange={setCostChoice}
            visible={cost.visible}
            manual={cost.manual}
            hasSaved={!!cost.hasCost}
            serviceId={serviceId}
            uom={uom}
            currency={currency}
            date={effectiveDate || today()}
            quantity={Number(quantity) || undefined}
          />
        ) : null}
        {problem ? (
          <p role="alert" className="text-body-s text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={write.isPending}>
            {write.isPending ? (initial ? 'Saving…' : 'Adding…') : initial ? 'Save line' : 'Add line'}
          </Button>
          <Button type="button" variant="secondary" onClick={close}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
