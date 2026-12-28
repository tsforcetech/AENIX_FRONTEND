import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ButtonLink } from '@/shared/ui/Button';
import { DocumentForm, FormFooter, fullRow } from '@/shared/ui/DocumentForm';
import { DateField, NumberedSection, ReadOnlyField, numberedForm } from '@/shared/ui/FormExtras';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { ProposalSection, type SubKey } from './ProposalSection';
import { emptyProposal, type Proposal } from './proposal-format';
import { createBody, fromQuotation, termsText, updateBody } from './proposal-structured';
import { bankLabel, useQuotationTemplates, type ChargeMeta, type StructuredQuotation } from './proposal-api';
import { templateLines, templatesNote, withStd, type PackagePick } from './proposal-apply';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { PageHeader } from '@/shared/ui/PageHeader';
import { DOCUMENT_SHORTCUTS, ShortcutsButton, useFormShortcuts } from '@/shared/ui/shortcuts';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { ErrorNote } from '@/features/master-data/master-ui';
import { LookupPick, useNames } from '@/features/ops-shared/LineGrid';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { LinesNote } from '@/shared/ui/LineItems';
import {
  COM,
  CURRENCY,
  PACKAGE,
  comPath,
  day,
  money,
  addDays,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  type Enquiry,
  type Paged,
  type Quotation,
  type QuoteLine,
} from './commercial-api';
import {
  CustomerCard,
  LinesTotals,
  PricedLinesTable,
  marginLines,
  blankLine,
  copyLine,
  isBlankLine,
  linePricing,
  lineRules,
  ratesPending,
  savedLine,
  summarise,
  useCustomerDetail,
  useServiceList,
  type PricedLine,
} from './PricedLines';
import { CustomerPick } from './CustomerPick';
import { CostMarginPanel, useMarginToggle } from './CostMargin';
import { useCostBasis } from './line-cost';
import { customerTermsDays, primaryContact, useCompanyCurrency, validityPresets } from './entry-defaults';
import { quoteLineBody, quoteLinesEditable } from './quote-lines';
import { DocEditFailureNote, FIXED_NOTE, LeaveGuard, useDocEdit } from './useDocEdit';

/**
 * New quotation as one document (OP003.01), laid out like the prototype's quotation page: customer and
 * contact, validity and terms, and the service lines priced in place — POST /quotations with `lines`
 * inline (CreateQuotationRequest). "Submit for approval" creates it, then POST /quotations/{id}/submit.
 *
 * QUOTE-FAST / COMMERCIAL-006: a "Proposal" section (requirements, facility, scope, conditions, bank,
 * documents, terms) that a server quotation template (BE-142) fills in one click, together with its lines.
 * Saved structured in the same single POST (BE-199): `proposalDetails`, `commercialTermClauses`,
 * `requiredDocuments`, `remittanceBankAccountId`, `templateId` (proposal-structured.ts).
 */
/** Before a template is chosen: empty sections with the standard checklists and the validity clause. */
const initialProposal = (): Proposal =>
  withStd({ ...emptyProposal(), clauses: [{ kind: 'validity', text: '', title: 'Validity' }] });

export function QuotationEditorPage() {
  return <QuotationEditor />;
}

/**
 * DOC-EDIT-1: edit a saved quotation on the same full screen as New (`/crm/quotations/$id/edit`): header,
 * proposal and every line, then one Save. Draft only (the server accepts line changes only then).
 */
export function EditQuotationPage() {
  const { id } = useParams({ strict: false });
  const qid = String(id ?? '');
  const can = useComCan();
  const allowed = can('quotation.manage');
  const q = useComGet<Quotation>(comPath('quotations', qid), !!qid && allowed);
  const crumbs = [
    { label: 'Quotations', to: '/crm/quotations' },
    ...(q.data?.id === qid ? [{ label: q.data.quotationNumber, to: `/crm/quotations/${qid}` }] : []),
  ];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Edit quotation" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change quotations" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit quotation" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  const x = q.data;
  if (!x || x.id !== qid) return <StatusMessage kind="loading" title="Loading quotation…" />;
  if (!quoteLinesEditable(x.status))
    return (
      <div>
        <PageHeader title={`Edit quotation ${x.quotationNumber}`} crumbs={crumbs} />
        <StatusMessage
          kind="empty"
          title="Only a draft quotation can be changed"
          description="Create a new revision on the quotation page to change it."
          action={
            <ButtonLink to="/crm/quotations/$id" params={{ id: x.id }} variant="secondary">
              Back to quotation {x.quotationNumber}
            </ButtonLink>
          }
        />
      </div>
    );
  return <QuotationEditor key={x.id} edit={x} />;
}

/** Charge metadata and scope of a saved line, sent back unchanged with its PUT (AddQuotationLineRequest). */
const keptMeta = (l: QuoteLine) => ({
  chargeKind: (l.chargeKind as string | null | undefined) ?? null,
  rateDisplayText: (l.rateDisplayText as string | null | undefined) ?? null,
  minimumCharge: l.minimumCharge == null ? null : Number(l.minimumCharge),
  chargingPeriod: (l.chargingPeriod as string | null | undefined) ?? null,
  customerProjectId: l.customerProjectId ?? null,
  warehouseId: (l.warehouseId as string | null | undefined) ?? null,
});

const EMPTY_DOC: Quotation = { id: '', concurrencyStamp: '', lines: [] } as unknown as Quotation;

function QuotationEditor({ edit }: { edit?: Quotation }) {
  const can = useComCan();
  const cost = useCostBasis(true);
  const [showCost, setShowCost] = useMarginToggle();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('quotation.manage');
  const companyCurrency = useCompanyCurrency();
  const [h, setH] = useState(() =>
    edit
      ? {
          quotationDate: edit.quotationDate,
          customerId: edit.customerId,
          enquiryId: edit.enquiryId ?? '',
          contactId: '',
          contactPerson: edit.contactPerson ?? '',
          contactEmail: edit.contactEmail ?? '',
          contactPhone: edit.contactPhone ?? '',
          currency: edit.currency,
          validFrom: edit.validFrom,
          validUntil: edit.validUntil,
          paymentTermsDays: edit.paymentTermsDays == null ? '' : String(edit.paymentTermsDays),
        }
      : {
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
        },
  );
  const [lines, setLines] = useState<PricedLine[]>(() =>
    edit?.lines.length ? edit.lines.map(savedLine) : [blankLine()],
  );
  const [proposal, setProposal] = useState<Proposal>(() =>
    edit ? withStd(fromQuotation(edit)) : initialProposal(),
  );
  const [template, setTemplate] = useState('');
  const [missing, setMissing] = useState<string[]>([]);
  const [packages, setPackages] = useState<PackagePick[]>([]);
  /** Charge metadata per line key (BE-136): from a template line or the copied quotation line. */
  const [meta, setMeta] = useState<Record<number, ChargeMeta>>({});
  const templates = useQuotationTemplates(allowed);
  const packageNames = useNames(PACKAGE);
  const active = (templates.data ?? []).filter((t) => t.template.isActive);
  const [openSubs, setOpenSubs] = useState<ReadonlySet<SubKey>>(() => new Set<SubKey>(['req']));
  const toggleSub = (k: SubKey) =>
    setOpenSubs((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const services = useServiceList(allowed);
  /** One click: fill every proposal section and add the template's lines (server template, BE-142). */
  const applyTemplate = (id: string) => {
    const dto = active.find((t) => t.template.id === id);
    if (!dto) return;
    const m = templateLines(dto, services.data ?? [], id);
    setTemplate(id);
    setProposal(withStd(m.proposal));
    setOpenSubs(new Set<SubKey>(['req']));
    setMissing(m.missing);
    // Template packages are priced by POST /quotations (create only); a saved quotation adds them on its page.
    setPackages(edit ? [] : m.packages);
    if (m.validityDays) setH((o) => ({ ...o, validUntil: addDays(o.validFrom, m.validityDays!) }));
    setMeta((x) => ({ ...x, ...m.meta }));
    setLines((ls) => {
      // Lines from an earlier template and empty lines make way; the user's own lines stay.
      const keep = ls.filter((l) => !l.origin && !isBlankLine(l));
      const next = [...keep, ...m.lines];
      return next.length ? next : [blankLine()];
    });
  };
  const [submitAfter, setSubmitAfter] = useState(false);
  // A saved quotation keeps its contact and terms: the customer defaults are not applied again.
  const [filledFor, setFilledFor] = useState(edit?.customerId ?? '');
  const set = (k: keyof typeof h) => (v: string) => setH((o) => ({ ...o, [k]: v }));
  const currency = h.currency || companyCurrency;

  // "Copy to new quotation" (FE-INT-07-G): prefill from an existing quotation; the user reviews and
  // saves, and the new draft gets its own number. Nothing is cancelled automatically.
  const search = useSearch({ strict: false }) as { copyFrom?: unknown };
  const copyFrom = !edit && typeof search.copyFrom === 'string' ? search.copyFrom : '';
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
    }));
    setProposal(withStd(fromQuotation(src as Quotation & StructuredQuotation)));
    const copied = src.lines.map(copyLine);
    setMeta(
      Object.fromEntries(
        copied.map((l, i) => {
          const s = src.lines[i] as Record<string, unknown>;
          return [
            l.key,
            {
              chargeKind: (s.chargeKind as string) ?? null,
              rateDisplayText: (s.rateDisplayText as string) ?? null,
              minimumCharge: s.minimumCharge == null ? null : Number(s.minimumCharge),
              chargingPeriod: (s.chargingPeriod as string) ?? null,
            },
          ];
        }),
      ),
    );
    setLines(copied.length ? copied : [blankLine()]);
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
    proposal,
    terms: termsText(proposal, h.validUntil),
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

  // DOC-EDIT-1: one Save for a saved quotation — header PUT, line DELETEs, PUTs and POSTs in turn.
  const saved = edit ?? EMPTY_DOC;
  const headerValues = {
    contactPerson: h.contactPerson.trim() || null,
    contactEmail: h.contactEmail.trim() || null,
    contactPhone: h.contactPhone.trim() || null,
    currency,
    validFrom: h.validFrom,
    validUntil: h.validUntil,
    paymentTermsDays: h.paymentTermsDays.trim() ? Number(h.paymentTermsDays) : null,
  };
  const proposalSnap = JSON.stringify([proposal, termsText(proposal, h.validUntil)]);
  const [proposalBase] = useState(proposalSnap);
  const lineBody = (l: PricedLine) => ({
    serviceId: l.serviceId,
    description: l.description.trim(),
    quantity: Number(l.quantity),
    unitOfMeasure: l.uom,
    currency,
    remarks: l.remarks.trim() || null,
    ...linePricing(l),
  });
  const de = useDocEdit<Quotation>({
    doc: saved,
    path: comPath('quotations', saved.id),
    lines,
    setLines,
    headerSnap: JSON.stringify([headerValues, proposalSnap]),
    forceChanged: () => currency !== saved.currency,
    build: {
      header: (stamp, doc) => ({
        method: 'put',
        path: comPath('quotations', saved.id),
        body: {
          ...headerValues,
          concurrencyStamp: stamp,
          // The proposal is sent only when it changed; omitted structured fields keep what is saved.
          ...(proposalSnap !== proposalBase ? updateBody(proposal, h.validUntil, doc) : {}),
        },
      }),
      remove: (id, stamp) => ({
        method: 'delete',
        path: withQuery(comPath('quotations', saved.id, `/lines/${encodeURIComponent(id)}`), {
          concurrencyStamp: stamp,
        }),
      }),
      update: (l, existing, stamp) => {
        const b = lineBody(l);
        return {
          method: 'put',
          path: withQuery(comPath('quotations', saved.id, `/lines/${encodeURIComponent(existing.id)}`), {
            concurrencyStamp: stamp,
          }),
          // Discount, planned vendor, cost and charge details the screen does not edit go back as saved.
          body: quoteLineBody(
            existing,
            {
              serviceId: b.serviceId,
              description: b.description,
              quantity: b.quantity,
              unitOfMeasure: b.unitOfMeasure,
              pricing: linePricing(l),
              extra: { ...keptMeta(existing), remarks: b.remarks },
            },
            currency,
            stamp,
          ),
        };
      },
      add: (l, stamp) => ({
        method: 'post',
        path: withQuery(comPath('quotations', saved.id, '/lines'), { concurrencyStamp: stamp }),
        body: {
          ...lineBody(l),
          pricingOverrideAuditId: null,
          concurrencyStamp: stamp,
          ...meta[l.key],
        },
      }),
    },
    label: (l, n) => `Line ${n} – ${l.description.trim() || 'new line'}`,
    removedLabel: (x) => `Remove ${x?.description ?? 'line'}`,
    onSaved: (changed) => {
      toast({ title: changed ? 'Quotation saved' : 'No changes to save' });
      void navigate({ to: '/crm/quotations/$id', params: { id: saved.id } });
    },
  });
  // Saving straight after choosing a template or a service: wait for the agreed rates, then save.
  const [queued, setQueued] = useState<boolean | null>(null);
  const pending = !!h.customerId && ratesPending(lines);

  const save = (andSubmit: boolean) => {
    if (write.isPending || de.busy) return;
    setSubmitAfter(andSubmit);
    if (pending) {
      setQueued(andSubmit);
      return;
    }
    if (!v.validate(rules(andSubmit))) return;
    if (edit) {
      de.save();
      return;
    }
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
      ...createBody(proposal, h.validUntil),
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

  useEffect(() => {
    if (queued === null || pending) return;
    const t = window.setTimeout(() => {
      setQueued(null);
      save(queued);
    });
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when the rates arrive
  }, [queued, pending]);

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
  const title = edit ? `Edit quotation ${edit.quotationNumber}` : 'New quotation';
  const crumbs = [
    { label: 'Quotations', to: '/crm/quotations' },
    ...(edit ? [{ label: edit.quotationNumber, to: `/crm/quotations/${edit.id}` }] : []),
  ];
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={title} crumbs={crumbs} />
      {edit ? (
        <>
          <LeaveGuard when={() => dirty && !de.saved.current} />
          <LinesNote>
            Change the details, proposal and lines here, then Save once. Removed lines are deleted and new
            lines added when you save. Saved prices stay as they are unless you change the service, unit,
            quantity or price.
          </LinesNote>
        </>
      ) : null}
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
        aria-label={edit ? 'Edit quotation' : 'New quotation'}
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
            {de.failure ? <DocEditFailureNote f={de.failure} /> : null}
            <FormFooter
              // Edit: leaving with changes is asked by LeaveGuard (also for the menu and Back).
              dirty={!edit && dirty && !write.isSuccess}
              saveDraft={
                edit
                  ? {
                      label: de.busyLabel ?? 'Save',
                      submit: true,
                      busy: de.busy || queued !== null,
                    }
                  : {
                      label: 'Save as draft',
                      submit: true,
                      busy: (write.isPending || queued !== null) && !submitAfter,
                    }
              }
              primary={
                !edit && can('quotation.submit')
                  ? {
                      label: 'Save and submit',
                      icon: <Send aria-hidden="true" />,
                      busy: (write.isPending || queued !== null) && submitAfter,
                      onClick: () => save(true),
                      title: 'Saves the quotation and sends it for approval',
                    }
                  : undefined
              }
              cancel={
                edit ? { to: '/crm/quotations/$id', params: { id: edit.id } } : { to: '/crm/quotations' }
              }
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
          {edit ? (
            <>
              <ReadOnlyField
                label="Customer"
                className={fullRow}
                value={edit.customerName ?? edit.customerCode ?? ''}
                hint={FIXED_NOTE}
              />
              {edit.enquiryId ? (
                <ReadOnlyField
                  label="For enquiry"
                  className={fullRow}
                  value={edit.enquiryNumber ?? 'Linked enquiry'}
                  hint={FIXED_NOTE}
                />
              ) : null}
            </>
          ) : (
            <CustomerPick
              required
              value={h.customerId}
              error={v.error('customerId')}
              onChange={(x) => setH((o) => ({ ...o, customerId: x, enquiryId: '' }))}
            />
          )}
          {!edit && h.customerId && (enquiries.data?.items.length ?? 0) > 0 ? (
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
          {edit ? (
            <>
              <ReadOnlyField label="Quotation number" value={edit.quotationNumber} hint={FIXED_NOTE} />
              <ReadOnlyField label="Quotation date" value={day(edit.quotationDate)} hint={FIXED_NOTE} />
            </>
          ) : (
            <>
              <AutoNumberField label="Quotation number" />
              <DateField
                label="Quotation date"
                name="quotationDate"
                required
                value={h.quotationDate}
                onChange={set('quotationDate')}
              />
            </>
          )}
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
            onChange={(c) => {
              set('currency')(c);
              // Lines priced in the old currency are priced again in the new one.
              if (edit) setLines((ls) => ls.map((l) => ({ ...l, savedKey: undefined })));
            }}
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

        <NumberedSection
          wide
          title="Proposal"
          description="Requirements, scope, conditions, bank, documents and terms. Start from a template — it also adds its lines."
        >
          <ProposalSection
            value={proposal}
            onChange={setProposal}
            templates={active.map((t) => ({ id: t.template.id, label: t.template.name }))}
            template={template}
            onTemplate={applyTemplate}
            templatesNote={templatesNote(templates.allowed, can('config.manage'))}
            open={openSubs}
            onToggle={toggleSub}
            missing={missing}
            currency={currency || 'AED'}
            validUntil={h.validUntil}
            paymentDays={h.paymentTermsDays}
            enabled={allowed}
            savedBank={edit?.remittanceBankAccount ? bankLabel(edit.remittanceBankAccount) : undefined}
          />
          {packages.length ? (
            <p className="text-body-s text-fg-muted" role="status">
              Service packages from the template, priced when saved:{' '}
              {packages
                .map((p) => `${packageNames[p.servicePackageId] ?? 'Package'} × ${p.quantity}`)
                .join(', ')}
              .
            </p>
          ) : null}
        </NumberedSection>

        <NumberedSection title="Notes">
          <TextareaField
            label="Notes"
            name="remarks"
            className={fullRow}
            rows={3}
            value={proposal.notes}
            hint="Printed after the proposal sections."
            onChange={(e) => setProposal((p) => ({ ...p, notes: e.target.value }))}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
