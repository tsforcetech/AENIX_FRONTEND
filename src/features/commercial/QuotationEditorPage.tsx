import { useNavigate, useSearch } from '@tanstack/react-router';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { DateField, NumberedSection, numberedForm } from '@/shared/ui/FormExtras';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DOCUMENT_SHORTCUTS, ShortcutsButton, useFormShortcuts } from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick } from '@/features/ops-shared/LineGrid';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { LinesNote } from '@/shared/ui/LineItems';
import {
  COM,
  CURRENCY,
  day,
  money,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  type Enquiry,
  type Paged,
  type Quotation,
} from './commercial-api';
import {
  CustomerCard,
  LinesTotals,
  PricedLinesTable,
  marginLines,
  blankLine,
  copyLine,
  linePricing,
  lineRules,
  summarise,
  useCustomerDetail,
  type PricedLine,
} from './PricedLines';
import { CustomerPick } from './CustomerPick';
import { CostMarginPanel, useMarginToggle } from './CostMargin';
import { useCostBasis } from './line-cost';
import { customerTermsDays, primaryContact, useCompanyCurrency, validityPresets } from './entry-defaults';

/**
 * New quotation as one document (OP003.01), laid out like the prototype's quotation page: customer and
 * contact, validity and terms, and the service lines priced in place — POST /quotations with `lines`
 * inline (CreateQuotationRequest). "Submit for approval" creates it, then POST /quotations/{id}/submit.
 */
const DEFAULT_TERMS =
  'Rates are valid for the period shown. Waiting, storage and additional services are charged at the agreed rates. VAT is charged as applicable.';

export function QuotationEditorPage() {
  const can = useComCan();
  const cost = useCostBasis(true);
  const [showCost, setShowCost] = useMarginToggle();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('quotation.manage');
  const companyCurrency = useCompanyCurrency();
  const [h, setH] = useState({
    quotationDate: today(),
    customerId: '',
    enquiryId: '',
    contactId: '',
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    currency: '',
    validFrom: today(),
    // No company or commercial validity setting exists in the contract: empty, with 7/15/30-day chips.
    validUntil: '',
    paymentTermsDays: '30',
    commercialTerms: DEFAULT_TERMS,
    remarks: '',
  });
  const [lines, setLines] = useState<PricedLine[]>(() => [blankLine()]);
  const [submitAfter, setSubmitAfter] = useState(false);
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const currency = h.currency || companyCurrency;

  // "Copy to new quotation" (FE-INT-07-G): prefill from an existing quotation; the user reviews and
  // saves, and the new draft gets its own number. Nothing is cancelled automatically.
  const search = useSearch({ strict: false }) as { copyFrom?: unknown };
  const copyFrom = typeof search.copyFrom === 'string' ? search.copyFrom : '';
  const source = useComGet<Quotation>(
    `${COM}/quotations/${encodeURIComponent(copyFrom)}`,
    allowed && !!copyFrom,
  );
  const [copied, setCopied] = useState('');
  const src = source.data;
  if (src && src.id === copyFrom && copied !== src.id) {
    setCopied(src.id);
    setFilledFor(src.customerId);
    setH((o) => ({
      ...o,
      customerId: src.customerId,
      enquiryId: src.enquiryId ?? '',
      contactId: '',
      contactPerson: src.contactPerson ?? '',
      contactEmail: src.contactEmail ?? '',
      contactPhone: src.contactPhone ?? '',
      currency: src.currency,
      paymentTermsDays: String(src.paymentTermsDays ?? o.paymentTermsDays),
      commercialTerms: src.commercialTerms ?? o.commercialTerms,
      remarks: src.remarks ?? '',
    }));
    setLines(src.lines.length ? src.lines.map(copyLine) : [blankLine()]);
  }

  const customer = useCustomerDetail(h.customerId, allowed);
  const enquiries = useComGet<Paged<Enquiry>>(
    withQuery(`${COM}/enquiries`, { customerId: h.customerId, page: '1', pageSize: '50' }),
    allowed && !!h.customerId && can('enquiry.view'),
  );
  // When a newly chosen customer loads, take its payment terms (CustomerDto.paymentTermsDays, else
  // creditDays) and primary contact (once per customer). CustomerDto has no currency: the document keeps
  // the company currency unless the user changes it.
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const primary = primaryContact(customer.contacts);
    setH((o) => ({
      ...o,
      paymentTermsDays: customerTermsDays(c) ?? o.paymentTermsDays,
      contactId: primary?.id ?? '',
      contactPerson: primary?.fullName ?? '',
      contactEmail: primary?.email ?? '',
      contactPhone: primary?.mobile || primary?.phone || '',
    }));
  }

  const { subtotal, unpriced } = summarise(lines);

  // The editor's checks (unchanged rules), per field so they show as you go and in the summary.
  const rules = (andSubmit: boolean) => ({
    customerId: !h.customerId && 'Choose the customer.',
    currency: !currency && 'Choose the currency.',
    validUntil: !h.validUntil
      ? 'Choose how long the quotation is valid (“Valid until”).'
      : h.validUntil < h.validFrom && '“Valid until” cannot be before “Valid from”.',
    ...lineRules(lines, andSubmit),
  });
  const v = useFormValidation(rules(submitAfter), { serverError: write.error });
  const dirty = useDirty({
    h,
    lines: lines.map((l) => [
      l.serviceId,
      l.description,
      l.quantity,
      l.uom,
      l.mode,
      l.manualPrice,
      l.reason,
      l.remarks,
    ]),
  });

  const save = (andSubmit: boolean) => {
    if (write.isPending) return;
    setSubmitAfter(andSubmit);
    if (!v.validate(rules(andSubmit))) return;
    const body = {
      quotationDate: h.quotationDate,
      customerId: h.customerId,
      enquiryId: h.enquiryId || null,
      contactPerson: h.contactPerson.trim() || null,
      contactEmail: h.contactEmail.trim() || null,
      contactPhone: h.contactPhone.trim() || null,
      currency,
      validFrom: h.validFrom,
      validUntil: h.validUntil,
      paymentTermsDays: h.paymentTermsDays.trim() ? Number(h.paymentTermsDays) : null,
      commercialTerms: h.commercialTerms.trim() || null,
      remarks: h.remarks.trim() || null,
      lines: lines.map((l) => ({
        serviceId: l.serviceId,
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unitOfMeasure: l.uom,
        currency,
        remarks: l.remarks.trim() || null,
        ...linePricing(l),
      })),
    };
    mutateNumbered(
      write,
      'QT',
      (n) => ({ method: 'post', path: `${COM}/quotations`, body: { ...body, quotationNumber: n } }),
      {
        onSuccess: (r) => {
          const q = (r ?? {}) as { id?: string; concurrencyStamp?: string };
          const open = () => q.id && void navigate({ to: '/crm/quotations/$id', params: { id: q.id } });
          if (!andSubmit || !q.id) {
            toast({ title: 'Quotation saved as draft' });
            open();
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
              onSuccess: () => {
                toast({ title: 'Quotation submitted for approval' });
                open();
              },
              onError: () => {
                toast({ title: 'Saved as draft, but it could not be submitted. Open it to see why.' });
                open();
              },
            },
          );
        },
      },
    );
  };

  // Ctrl/⌘+S, Ctrl/⌘+Enter and Esc come from the footer; Alt+N still adds a line.
  useFormShortcuts({ onAddLine: () => setLines((ls) => [...ls, blankLine()]) });

  if (!allowed)
    return (
      <div>
        <PageHeader title="New quotation" crumbs={[{ label: 'Quotations', to: '/crm/quotations' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create quotations" />
      </div>
    );

  const cur = currency;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="New quotation" crumbs={[{ label: 'Quotations', to: '/crm/quotations' }]} />
      {copyFrom ? (
        source.error ? (
          <ErrorNote error={source.error} />
        ) : src ? (
          <LinesNote>
            Copied from quotation {src.quotationNumber}. Change, add or remove lines here, then save — the new
            quotation gets its own number. {src.quotationNumber} stays as it is; cancel it yourself if it is
            no longer needed. Agreed rates are looked up again for today.
          </LinesNote>
        ) : (
          <StatusMessage kind="loading" title="Copying the quotation…" />
        )
      ) : null}
      <DocumentForm
        aria-label="New quotation"
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save as draft', submit: true, busy: write.isPending && !submitAfter }}
              primary={
                can('quotation.submit')
                  ? {
                      label: 'Save and submit',
                      icon: <Send aria-hidden="true" />,
                      busy: write.isPending && submitAfter,
                      onClick: () => save(true),
                      title: 'Saves the quotation and sends it for approval',
                    }
                  : undefined
              }
              cancel={{ to: '/crm/quotations' }}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              summary={
                <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span>
                    Total <strong className="tabular-nums">{money(subtotal, cur)}</strong>
                  </span>
                  <span className="text-fg-muted">
                    {lines.length} {lines.length === 1 ? 'line' : 'lines'}
                    {unpriced ? ` · ${unpriced} not priced` : ''}
                  </span>
                </p>
              }
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          <CustomerPick
            required
            value={h.customerId}
            error={v.error('customerId')}
            onChange={(x) => setH((o) => ({ ...o, customerId: x, enquiryId: '' }))}
          />
          {h.customerId && (enquiries.data?.items.length ?? 0) > 0 ? (
            <SelectField
              label="For enquiry"
              className={fullRow}
              name="enquiryId"
              value={h.enquiryId}
              onChange={(e) => set('enquiryId')(e.target.value)}
              options={[
                { value: '', label: 'Not linked to an enquiry' },
                ...(enquiries.data?.items ?? []).map((e) => ({
                  value: e.id,
                  label: `${e.enquiryNumber} · ${e.subject} · ${day(e.enquiryDate)}`,
                })),
              ]}
            />
          ) : null}
          {customer.data ? (
            <div className={fullRow}>
              <CustomerCard c={customer.data} />
            </div>
          ) : null}
          {customer.contacts.length ? (
            <SelectField
              label="Contact person"
              name="contactId"
              className={fullRow}
              value={h.contactId}
              onChange={(e) => {
                const x = customer.contacts.find((k) => k.id === e.target.value);
                setH((o) => ({
                  ...o,
                  contactId: e.target.value,
                  contactPerson: x?.fullName ?? '',
                  contactEmail: x?.email ?? '',
                  contactPhone: x?.mobile || x?.phone || '',
                }));
              }}
              options={[
                { value: '', label: 'Someone else (type below)' },
                ...customer.contacts.map((k) => ({
                  value: k.id,
                  label: `${k.fullName}${k.jobTitle ? ` · ${k.jobTitle}` : ''}${k.isPrimary ? ' (primary)' : ''}`,
                })),
              ]}
            />
          ) : null}
          <TextField
            label="Attention"
            name="contactPerson"
            value={h.contactPerson}
            onChange={(e) => set('contactPerson')(e.target.value)}
          />
          <TextField
            label="Email"
            name="contactEmail"
            type="email"
            value={h.contactEmail}
            onChange={(e) => set('contactEmail')(e.target.value)}
          />
          <TextField
            label="Phone"
            name="contactPhone"
            type="tel"
            value={h.contactPhone}
            onChange={(e) => set('contactPhone')(e.target.value)}
          />
        </NumberedSection>

        <NumberedSection title="Details">
          <AutoNumberField label="Quotation number" />
          <DateField
            label="Quotation date"
            name="quotationDate"
            required
            value={h.quotationDate}
            onChange={set('quotationDate')}
          />
          <DateField
            label="Valid from"
            name="validFrom"
            required
            value={h.validFrom}
            onChange={set('validFrom')}
          />
          <DateField
            label="Valid until"
            name="validUntil"
            required
            value={h.validUntil}
            onChange={set('validUntil')}
            error={v.error('validUntil')}
            presetsLabel="Quick validity"
            presets={validityPresets(h.validFrom)}
          />
          <LookupPick
            label="Currency"
            name="currency"
            required
            spec={CURRENCY}
            value={currency}
            error={v.error('currency')}
            onChange={set('currency')}
          />
          <TextField
            label="Payment terms (days)"
            name="paymentTermsDays"
            inputMode="numeric"
            value={h.paymentTermsDays}
            onChange={(e) => set('paymentTermsDays')(e.target.value)}
            hint="Taken from the customer when you choose one; change if needed."
          />
        </NumberedSection>

        <NumberedSection
          wide
          title="Items"
          description={`Search a service — the price comes from the customer’s agreed rates. Amounts in ${cur}.`}
        >
          <PricedLinesTable
            caption="Quotation price lines"
            lines={lines}
            setLines={setLines}
            customerId={h.customerId}
            currency={currency}
            date={h.quotationDate}
            manualAllowed={can('quotation.manual_price')}
            enabled={allowed}
            fieldError={v.error}
            costBasis={cost.basis}
            showCost={cost.visible && showCost}
          />
          <LinesTotals subtotal={subtotal} unpriced={unpriced} currency={cur} />
          {cost.visible ? (
            <CostMarginPanel
              basis={cost.basis}
              loading={cost.loading}
              lines={marginLines(lines)}
              currency={currency}
              date={h.quotationDate}
              show={showCost}
              onShow={setShowCost}
            />
          ) : null}
        </NumberedSection>

        <NumberedSection title="Terms and notes">
          <TextareaField
            label="Terms and conditions"
            name="commercialTerms"
            rows={4}
            value={h.commercialTerms}
            onChange={(e) => set('commercialTerms')(e.target.value)}
          />
          <TextareaField
            label="Remarks"
            name="remarks"
            rows={3}
            value={h.remarks}
            onChange={(e) => set('remarks')(e.target.value)}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
