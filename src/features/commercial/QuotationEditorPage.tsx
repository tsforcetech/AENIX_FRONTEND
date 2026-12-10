import { useNavigate, useSearch } from '@tanstack/react-router';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { PageHeader } from '@/shared/ui/PageHeader';
import {
  ENTRY_SHORTCUTS,
  Kbd,
  MOD,
  ShortcutsButton,
  StickyActionBar,
  useFormShortcuts,
} from '@/shared/ui/shortcuts';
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
  CUSTOMER,
  addDays,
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
  blankLine,
  copyLine,
  linePricing,
  linesProblem,
  summarise,
  useCustomerDetail,
  type PricedLine,
} from './PricedLines';

/**
 * New quotation as one document (OP003.01), laid out like the prototype's quotation page: customer and
 * contact, validity and terms, and the service lines priced in place — POST /quotations with `lines`
 * inline (CreateQuotationRequest). "Submit for approval" creates it, then POST /quotations/{id}/submit.
 */
const DEFAULT_TERMS =
  'Rates are valid for the period shown. Waiting, storage and additional services are charged at the agreed rates. VAT is charged as applicable.';

export function QuotationEditorPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('quotation.manage');
  const [h, setH] = useState({
    quotationDate: today(),
    customerId: '',
    enquiryId: '',
    contactId: '',
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    currency: 'AED',
    validFrom: today(),
    validUntil: addDays(today(), 30),
    paymentTermsDays: '30',
    commercialTerms: DEFAULT_TERMS,
    remarks: '',
  });
  const [lines, setLines] = useState<PricedLine[]>(() => [blankLine()]);
  const [problem, setProblem] = useState<string>();
  const [submitAfter, setSubmitAfter] = useState(false);
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));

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
  // When a newly chosen customer loads, take its payment terms and primary contact (once per customer).
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const primary = customer.contacts.find((x) => x.isPrimary) ?? customer.contacts[0];
    setH((o) => ({
      ...o,
      paymentTermsDays: String(c.paymentTermsDays ?? c.creditDays ?? o.paymentTermsDays),
      contactId: primary?.id ?? '',
      contactPerson: primary?.fullName ?? '',
      contactEmail: primary?.email ?? '',
      contactPhone: primary?.mobile || primary?.phone || '',
    }));
  }

  const { subtotal, unpriced } = summarise(lines);

  const save = (andSubmit: boolean) => {
    if (write.isPending) return;
    setProblem(undefined);
    const p = !h.customerId
      ? 'Choose the customer.'
      : !h.currency
        ? 'Choose the currency.'
        : h.validUntil < h.validFrom
          ? '“Valid until” cannot be before “Valid from”.'
          : linesProblem(lines, andSubmit);
    if (p) return setProblem(p);
    setSubmitAfter(andSubmit);
    const body = {
      quotationDate: h.quotationDate,
      customerId: h.customerId,
      enquiryId: h.enquiryId || null,
      contactPerson: h.contactPerson.trim() || null,
      contactEmail: h.contactEmail.trim() || null,
      contactPhone: h.contactPhone.trim() || null,
      currency: h.currency,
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
        currency: h.currency,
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

  useFormShortcuts({
    onSave: () => save(false),
    onPrimary: () => save(true),
    onAddLine: () => setLines((ls) => [...ls, blankLine()]),
  });

  if (!allowed)
    return (
      <div>
        <PageHeader title="New quotation" crumbs={[{ label: 'Quotations', to: '/crm/quotations' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create quotations" />
      </div>
    );

  const cur = h.currency || 'AED';
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="New quotation"
        crumbs={[{ label: 'Quotations', to: '/crm/quotations' }]}
        description="Who it is for, the services and prices, validity and terms — as the customer will receive it."
      />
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
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
      >
        <Card>
          <CardHeader title="Customer & contact" />
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-3 sm:col-span-2">
              <LookupPick
                label="Customer"
                required
                spec={CUSTOMER}
                value={h.customerId}
                onChange={(v) => setH((o) => ({ ...o, customerId: v, enquiryId: '' }))}
              />
              <CustomerCard c={customer.data} />
            </div>
            {customer.contacts.length ? (
              <SelectField
                label="Contact person"
                className="sm:col-span-2"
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
              value={h.contactPerson}
              onChange={(e) => set('contactPerson')(e.target.value)}
            />
            <TextField
              label="Email"
              type="email"
              value={h.contactEmail}
              onChange={(e) => set('contactEmail')(e.target.value)}
            />
            <TextField
              label="Phone"
              type="tel"
              value={h.contactPhone}
              onChange={(e) => set('contactPhone')(e.target.value)}
            />
            {h.customerId && (enquiries.data?.items.length ?? 0) > 0 ? (
              <SelectField
                label="For enquiry (optional)"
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
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Quotation details" />
          <CardBody className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <AutoNumberField label="Quotation number" />
            <TextField
              label="Quotation date"
              type="date"
              required
              value={h.quotationDate}
              onChange={(e) => set('quotationDate')(e.target.value)}
            />
            <LookupPick
              label="Currency"
              required
              spec={CURRENCY}
              value={h.currency}
              onChange={set('currency')}
            />
            <TextField
              label="Valid from"
              type="date"
              required
              value={h.validFrom}
              onChange={(e) => set('validFrom')(e.target.value)}
            />
            <div className="space-y-1.5">
              <TextField
                label="Valid until"
                type="date"
                required
                value={h.validUntil}
                onChange={(e) => set('validUntil')(e.target.value)}
                error={h.validUntil < h.validFrom ? 'Before “Valid from”.' : undefined}
              />
              <div className="flex flex-wrap gap-1" role="group" aria-label="Quick validity">
                {[15, 30, 60, 90].map((n) => (
                  <Button
                    key={n}
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => set('validUntil')(addDays(h.validFrom, n))}
                  >
                    {n} days
                  </Button>
                ))}
              </div>
            </div>
            <TextField
              label="Payment terms (days)"
              inputMode="numeric"
              value={h.paymentTermsDays}
              onChange={(e) => set('paymentTermsDays')(e.target.value)}
              hint="Taken from the customer; change if needed."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Price lines"
            description={`Search a service — the price comes from the customer’s agreed rates. Amounts in ${cur}.`}
          />
          <CardBody>
            <PricedLinesTable
              caption="Quotation price lines"
              lines={lines}
              setLines={setLines}
              customerId={h.customerId}
              currency={h.currency}
              date={h.quotationDate}
              manualAllowed={can('quotation.manual_price')}
              enabled={allowed}
            />
            <div className="mt-6 border-t border-border-subtle pt-5">
              <LinesTotals subtotal={subtotal} unpriced={unpriced} currency={cur} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Terms" description="Terms shown to the customer." />
          <CardBody className="grid gap-5 lg:grid-cols-2">
            <TextareaField
              label="Terms and conditions"
              rows={4}
              value={h.commercialTerms}
              onChange={(e) => set('commercialTerms')(e.target.value)}
            />
            <TextareaField
              label="Remarks"
              rows={4}
              value={h.remarks}
              onChange={(e) => set('remarks')(e.target.value)}
            />
          </CardBody>
        </Card>

        {problem ? (
          <p role="alert" className="text-body-s font-medium text-danger">
            {problem}
          </p>
        ) : null}
        {write.error ? <ErrorNote error={write.error} /> : null}

        <StickyActionBar
          summary={
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-body-s">
              <span>
                Total <strong className="tabular-nums">{money(subtotal, cur)}</strong>
              </span>
              <span className="text-fg-muted">
                {lines.length} line(s){unpriced ? ` · ${unpriced} not priced` : ''}
              </span>
              <span className="hidden items-center gap-1 text-caption text-fg-muted md:flex">
                <Kbd>{MOD}</Kbd>+<Kbd>S</Kbd> draft · <Kbd>{MOD}</Kbd>+<Kbd>Enter</Kbd> submit
              </span>
            </p>
          }
        >
          <ShortcutsButton shortcuts={ENTRY_SHORTCUTS} />
          <ButtonLink to="/crm/quotations" variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" variant="secondary" busy={write.isPending && !submitAfter}>
            Save draft
          </Button>
          <Button
            type="button"
            icon={<Send aria-hidden="true" />}
            busy={write.isPending && submitAfter}
            onClick={() => save(true)}
          >
            Submit for approval
          </Button>
        </StickyActionBar>
      </form>
    </div>
  );
}
