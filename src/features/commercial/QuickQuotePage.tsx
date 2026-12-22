import { Link } from '@tanstack/react-router';
import { CheckCircle2, Send, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { Card, CardBody } from '@/shared/ui/Card';
import { TextField } from '@/shared/ui/Field';
import { FormErrorSummary, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { ErrorNote } from '@/features/master-data/master-ui';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { PrintButton } from '@/features/documents/PrintButton';
import { COM, addDays, money, today, useComCan, useComWrite, withQuery } from './commercial-api';
import {
  CustomerCard,
  LinesTotals,
  PricedLinesTable,
  blankLine,
  isBlankLine,
  linePricing,
  lineRules,
  marginLines,
  ratesPending,
  summarise,
  unitPrice,
  useCustomerDetail,
  useServiceList,
  type PricedLine,
} from './PricedLines';
import { CustomerPick } from './CustomerPick';
import { CostMarginPanel, useMarginToggle } from './CostMargin';
import { useCostBasis } from './line-cost';
import { customerTermsDays, primaryContact, useCompanyCurrency } from './entry-defaults';
import { VOLUME_UNITS, emptyProposal, type Proposal } from './proposal-format';
import { createBody } from './proposal-structured';
import { useQuotationTemplates, type ChargeMeta } from './proposal-api';
import { templateLines, templatesNote, withStd, type PackagePick } from './proposal-apply';

/**
 * Quick quote (owner rule: "within seconds we need to give one quotation"). One screen:
 * customer → what (template) → how much and how long → prices with cost and margin → save → print.
 * Saves exactly what the full editor saves, in one call (BE-199): POST /commercial/quotations with the
 * lines and template packages inline, the structured proposal (`proposalDetails`, clauses, documents,
 * bank) and `templateId` (CreateQuotationRequest), then optionally POST /quotations/{id}/submit.
 * The types offered are the company's server quotation templates (BE-142).
 */
const VALIDITY = [7, 15, 30] as const;
const MONTHS = ['1', '3', '6', '12'] as const;

const blankProposal = (): Proposal =>
  withStd({ ...emptyProposal(), clauses: [{ kind: 'validity', text: '', title: 'Validity' }] });

/** "Per pallet per day" style storage notes: the monthly estimate multiplies by 30 days. */
export const perDay = (note: string | undefined) =>
  /per\s+day|per\s+\w+\s+per\s+day|\/\s*day/i.test(note ?? '');

/** Estimated monthly storage for the main storage line (null when it has no price or quantity yet). */
export function monthlyEstimate(line: PricedLine | undefined): number | null {
  if (!line) return null;
  const p = unitPrice(line);
  const q = Number(line.quantity);
  if (p === undefined || line.mode === 'later' || !(q > 0)) return null;
  return p * q * (perDay(line.remarks) ? 30 : 1);
}

interface Done {
  id: string;
  number: string;
  submitted: boolean;
}

export function QuickQuotePage() {
  const can = useComCan();
  const allowed = can('quotation.manage');
  const cost = useCostBasis(true);
  const [showCost, setShowCost] = useMarginToggle();
  const toast = useToast();
  const write = useComWrite();
  const companyCurrency = useCompanyCurrency();
  const services = useServiceList(allowed);
  const [customerId, setCustomerId] = useState('');
  const [filledFor, setFilledFor] = useState('');
  const [contact, setContact] = useState({ person: '', email: '', phone: '' });
  const [paymentDays, setPaymentDays] = useState('30');
  const [template, setTemplate] = useState('');
  const [proposal, setProposal] = useState<Proposal>(blankProposal);
  const [packages, setPackages] = useState<PackagePick[]>([]);
  const [meta, setMeta] = useState<Record<number, ChargeMeta>>({});
  const templates = useQuotationTemplates(allowed);
  const active = (templates.data ?? []).filter((t) => t.template.isActive);
  const [volume, setVolume] = useState('');
  const [months, setMonths] = useState('');
  const [validDays, setValidDays] = useState<number>(15);
  const [lines, setLines] = useState<PricedLine[]>(() => [blankLine()]);
  const [storageKey, setStorageKey] = useState<number>();
  const [missing, setMissing] = useState<string[]>([]);
  const [submitAfter, setSubmitAfter] = useState(false);
  const [queued, setQueued] = useState<boolean | null>(null);
  const [done, setDone] = useState<Done>();

  const currency = companyCurrency;
  const date = today();
  const validUntil = addDays(date, validDays);
  const customer = useCustomerDetail(customerId, allowed);
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const primary = primaryContact(customer.contacts);
    setPaymentDays(customerTermsDays(c) ?? '30');
    setContact({
      person: primary?.fullName ?? '',
      email: primary?.email ?? '',
      phone: primary?.mobile || primary?.phone || '',
    });
  }

  const choose = (id: string) => {
    const dto = active.find((t) => t.template.id === id);
    if (!dto) return;
    const m = templateLines(dto, services.data ?? [], id);
    setTemplate(id);
    const p = withStd(m.proposal);
    setProposal({
      ...p,
      volume: volume || p.volume,
      volumeUnit: volume && !p.volumeUnit ? 'Pallets' : p.volumeUnit,
      durationMonths: months || p.durationMonths,
    });
    if (months === '' && p.durationMonths) setMonths(p.durationMonths);
    if (m.validityDays) setValidDays(m.validityDays);
    setMissing(m.missing);
    setPackages(m.packages);
    setMeta((x) => ({ ...x, ...m.meta }));
    const added = m.lines.map((l, i) => (i === 0 && Number(volume) > 0 ? { ...l, quantity: volume } : l));
    setStorageKey(added[0]?.key);
    setLines((ls) => {
      const keep = ls.filter((l) => !l.origin && !isBlankLine(l));
      const next = [...added, ...keep];
      return next.length ? next : [blankLine()];
    });
  };
  const changeVolume = (v: string) => {
    setVolume(v);
    // A number with "TBD" would print as TBD: assume pallets until the user picks another unit.
    setProposal((p) => ({
      ...p,
      volume: v,
      volumeUnit: v.trim() && (!p.volumeUnit || p.volumeUnit === 'TBD') ? 'Pallets' : p.volumeUnit,
    }));
    if (storageKey !== undefined && Number(v) > 0)
      setLines((ls) => ls.map((l) => (l.key === storageKey ? { ...l, quantity: v } : l)));
  };
  const changeMonths = (m: string) => {
    setMonths(m);
    setProposal((p) => ({ ...p, durationMonths: m }));
  };

  const { subtotal, unpriced } = summarise(lines);
  const storage = lines.find((l) => l.key === storageKey);
  const monthly = monthlyEstimate(storage);
  const rules = (andSubmit: boolean) => ({
    customerId: !customerId && 'Choose the customer.',
    currency: !currency && 'The company currency is not set; use the full editor to choose one.',
    ...lineRules(lines, andSubmit),
  });
  const v = useFormValidation(rules(submitAfter), { serverError: write.error });
  const pending = !!customerId && ratesPending(lines);

  const save = (andSubmit: boolean) => {
    if (write.isPending) return;
    setSubmitAfter(andSubmit);
    if (pending) {
      setQueued(andSubmit);
      return;
    }
    if (!v.validate(rules(andSubmit))) return;
    const body = {
      quotationDate: date,
      customerId,
      enquiryId: null,
      contactPerson: contact.person.trim() || null,
      contactEmail: contact.email.trim() || null,
      contactPhone: contact.phone.trim() || null,
      currency,
      validFrom: date,
      validUntil,
      paymentTermsDays: paymentDays.trim() ? Number(paymentDays) : null,
      ...createBody(proposal, validUntil),
      templateId: template || null,
      lines: lines.map((l) => ({
        serviceId: l.serviceId,
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unitOfMeasure: l.uom,
        currency,
        remarks: l.remarks.trim() || null,
        ...linePricing(l),
        ...meta[l.key],
      })),
      packages: packages.length
        ? packages.map((p) => ({ servicePackageId: p.servicePackageId, quantityMultiplier: p.quantity }))
        : null,
    };
    mutateNumbered(
      write,
      'QT',
      (n) => ({ method: 'post', path: `${COM}/quotations`, body: { ...body, quotationNumber: n } }),
      {
        onSuccess: (r) => {
          const q = (r ?? {}) as { id?: string; quotationNumber?: string; concurrencyStamp?: string };
          if (!q.id) return;
          const finish = (submitted: boolean) =>
            setDone({ id: q.id!, number: q.quotationNumber ?? 'Quotation', submitted });
          if (!andSubmit) {
            toast({ title: `Quotation ${q.quotationNumber ?? ''} saved` });
            finish(false);
            return;
          }
          write.mutate(
            {
              method: 'post',
              path: withQuery(`${COM}/quotations/${encodeURIComponent(q.id)}/submit`, {
                concurrencyStamp: q.concurrencyStamp,
              }),
              body: { concurrencyStamp: q.concurrencyStamp },
            },
            {
              onSuccess: () => finish(true),
              onError: () => {
                toast({ title: 'Saved as draft, but it could not be submitted. Open it to see why.' });
                finish(false);
              },
            },
          );
        },
      },
    );
  };

  useEffect(() => {
    if (queued === null || pending) return;
    const t = window.setTimeout(() => {
      setQueued(null);
      save(queued);
    });
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the rates arrive
  }, [queued, pending]);

  const reset = () => {
    setDone(undefined);
    setCustomerId('');
    setFilledFor('');
    setTemplate('');
    setVolume('');
    setMonths('');
    setLines([blankLine()]);
    setStorageKey(undefined);
    setMissing([]);
    setPackages([]);
    setMeta({});
    setProposal(blankProposal());
    write.reset();
  };

  const crumbs = [{ label: 'Quotations', to: '/crm/quotations' }];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Quick quote" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to create quotations" />
      </div>
    );

  if (done)
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeader title="Quick quote" crumbs={crumbs} />
        <Card>
          <CardBody>
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" aria-hidden="true" />
              <div className="min-w-0 space-y-3">
                <h2 className="text-title-s font-semibold">
                  Quotation {done.number} {done.submitted ? 'saved and sent for approval' : 'saved'}
                </h2>
                <p className="text-body-s text-fg-muted">
                  Print or download the PDF for the customer, or open it to change anything.
                </p>
                <div className="flex flex-wrap gap-2">
                  <PrintButton
                    documentTypeCode="QUOTATION"
                    sourceResourceId={done.id}
                    sourceLabel={`quotation ${done.number}`}
                    label="Print / PDF"
                  />
                  <Link
                    to="/crm/quotations/$id"
                    params={{ id: done.id }}
                    className="inline-flex h-9 items-center rounded-lg px-3 text-body-s font-medium text-brand ring-1 ring-border hover:bg-surface-muted"
                  >
                    Open quotation
                  </Link>
                  <Button variant="ghost" icon={<Zap aria-hidden="true" />} onClick={reset}>
                    New quick quote
                  </Button>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    );

  const chip = (pressed: boolean) =>
    `rounded-full px-3 py-1.5 text-body-s font-medium ring-1 transition-colors ${
      pressed
        ? 'bg-primary text-primary-fg ring-primary'
        : 'bg-surface text-fg ring-border hover:bg-surface-muted'
    }`;
  const step = (n: number, title: string, hint?: string) => (
    <div className="mb-3 flex items-baseline gap-2">
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-caption font-semibold text-brand"
      >
        {n}
      </span>
      <h2 className="text-body font-semibold">{title}</h2>
      {hint ? <span className="text-caption text-fg-muted">{hint}</span> : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="Quick quote"
        description="Customer, type, volume — prices, cost and margin fill in. Save and print in one go."
        crumbs={crumbs}
        actions={
          <Link to="/crm/quotations/new" className="text-body-s font-medium text-brand hover:underline">
            Full editor
          </Link>
        }
      />
      <form
        aria-label="Quick quote"
        noValidate
        className="space-y-4"
        {...v.formProps}
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
      >
        <FormErrorSummary {...v.summary} />
        <Card>
          <CardBody>
            {step(1, 'Customer')}
            <div className="grid gap-4 sm:grid-cols-2">
              <CustomerPick
                required
                value={customerId}
                error={v.error('customerId')}
                onChange={setCustomerId}
              />
            </div>
            {c ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <CustomerCard c={c} />
                </div>
                <TextField
                  label="Attention"
                  value={contact.person}
                  onChange={(e) => setContact((x) => ({ ...x, person: e.target.value }))}
                />
                <TextField
                  label="Email"
                  type="email"
                  value={contact.email}
                  onChange={(e) => setContact((x) => ({ ...x, email: e.target.value }))}
                />
                <TextField
                  label="Payment terms (days)"
                  inputMode="numeric"
                  value={paymentDays}
                  onChange={(e) => setPaymentDays(e.target.value)}
                />
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            {step(2, 'What are you quoting?', 'Fills the lines and the proposal')}
            {active.length ? null : (
              <p className="text-body-s text-fg-muted">
                {templates.isPending && templates.allowed
                  ? 'Loading quotation templates…'
                  : templatesNote(templates.allowed, can('config.manage'))}{' '}
                Add the lines below.
              </p>
            )}
            <div
              role="group"
              aria-label="Quotation type"
              className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5"
            >
              {active.map(({ template: t }) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={template === t.id}
                  disabled={services.isPending}
                  onClick={() => choose(t.id)}
                  className={`rounded-xl px-3 py-3 text-left text-body-s font-medium ring-1 transition-colors disabled:opacity-60 ${
                    template === t.id
                      ? 'bg-brand-subtle text-brand ring-2 ring-brand'
                      : 'bg-surface text-fg ring-border hover:bg-surface-muted'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {missing.length ? (
              <p className="mt-2 text-caption text-fg-muted">Not added: {missing.join(', ')}.</p>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            {step(3, 'How much and how long?')}
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-40">
                <TextField
                  label="Volume"
                  inputMode="decimal"
                  value={volume}
                  onChange={(e) => changeVolume(e.target.value)}
                  hint={storage ? 'Sets the storage line quantity' : undefined}
                />
              </div>
              <div className="w-40">
                <label className="block text-body-s font-medium" htmlFor="qq-unit">
                  Unit
                </label>
                <select
                  id="qq-unit"
                  className="mt-1 h-10 w-full rounded-lg bg-surface px-3 text-body-s ring-1 ring-border"
                  value={proposal.volumeUnit}
                  onChange={(e) => setProposal((p) => ({ ...p, volumeUnit: e.target.value }))}
                >
                  {VOLUME_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div role="group" aria-label="Storage period" className="flex flex-wrap items-center gap-2">
                <span className="text-body-s font-medium">Period</span>
                {MONTHS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={months === m}
                    className={chip(months === m)}
                    onClick={() => changeMonths(m)}
                  >
                    {m} {m === '1' ? 'month' : 'months'}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Valid for" className="flex flex-wrap items-center gap-2">
                <span className="text-body-s font-medium">Valid for</span>
                {VALIDITY.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={validDays === d}
                    className={chip(validDays === d)}
                    onClick={() => setValidDays(d)}
                  >
                    {d} days
                  </button>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            {step(
              4,
              'Prices',
              `Agreed rate or standard price fills in — type over any price. Amounts in ${currency}.`,
            )}
            <PricedLinesTable
              caption="Quick quote lines"
              lines={lines}
              setLines={setLines}
              customerId={customerId}
              currency={currency}
              date={date}
              manualAllowed={can('quotation.manual_price')}
              enabled={allowed}
              fieldError={v.error}
              costBasis={cost.basis}
              showCost={cost.visible && showCost}
            />
            <LinesTotals subtotal={subtotal} unpriced={unpriced} currency={currency} />
            {cost.visible ? (
              <CostMarginPanel
                basis={cost.basis}
                loading={cost.loading}
                lines={marginLines(lines)}
                currency={currency}
                date={date}
                show={showCost}
                onShow={setShowCost}
              />
            ) : null}
          </CardBody>
        </Card>

        <div
          data-form-footer
          className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-border-subtle bg-surface px-4 py-3 sm:mx-0 sm:rounded-xl sm:border sm:shadow-sm"
        >
          <p className="mr-auto flex flex-wrap items-baseline gap-x-4 gap-y-1 text-body-s" aria-live="polite">
            <span>
              Total <strong className="tabular-nums">{money(subtotal, currency)}</strong>
            </span>
            {monthly != null ? (
              <span>
                Storage ≈ <strong className="tabular-nums">{money(monthly, currency)}</strong> / month
              </span>
            ) : null}
            <span className="text-fg-muted">
              {lines.length} {lines.length === 1 ? 'line' : 'lines'}
              {unpriced ? ` · ${unpriced} not priced` : ''} · valid until {validUntil}
            </span>
          </p>
          {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
          <Button type="submit" variant="secondary" disabled={write.isPending || queued !== null}>
            {(write.isPending || queued !== null) && !submitAfter ? 'Saving…' : 'Save quotation'}
          </Button>
          {can('quotation.submit') ? (
            <Button
              type="button"
              icon={<Send aria-hidden="true" />}
              disabled={write.isPending || queued !== null}
              onClick={() => save(true)}
            >
              {(write.isPending || queued !== null) && submitAfter ? 'Saving…' : 'Save and submit'}
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
