import { useNavigate, useParams } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/shared/api/http';
import { DataTable } from '@/shared/ui/DataTable';
import { useSession } from '@/shared/auth/session';
import type { ComboOption } from '@/shared/ui/Combobox';
import { DocumentForm, FormFooter, FormRow, fullRow } from '@/shared/ui/DocumentForm';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import type { Rules } from '@/shared/ui/form-validation';
import {
  DateField,
  MoreDetails,
  NumberedSection,
  ReadOnlyField,
  Segmented,
  numberedForm,
} from '@/shared/ui/FormExtras';
import { d, mutateNumbered } from '@/features/ops-shared/ops-ui';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { useToast } from '@/shared/ui/Toast';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { DOCUMENT_SHORTCUTS, ShortcutsButton, useFormShortcuts } from '@/shared/ui/shortcuts';
import { ErrorNote } from '@/features/master-data/master-ui';
import { CustomerCard, useCustomerDetail, type Contact } from './PricedLines';
import { useLookup } from '@/features/master-data/master-api';
import type { LookupSpec } from '@/features/master-data/registry';
import {
  LineGrid,
  LookupPick,
  checkLines,
  toLines,
  useNames,
  type GridCol,
  type GridValue,
} from '@/features/ops-shared/LineGrid';
import {
  BRANCH,
  COM,
  ENQ_TYPE,
  PIPELINE,
  SERVICE,
  SOURCE,
  comKey,
  comPath,
  day,
  nul,
  today,
  useComCan,
  useComGet,
  useComWrite,
  withQuery,
  type Enquiry,
} from './commercial-api';
import { saveEnquiryEdit } from './enquiry-edit-save';
import { CustomerPick } from './CustomerPick';
import { primaryContact, readLastBranch, rememberBranch } from './entry-defaults';

/** Active options of a lookup for grid pickers. */
export function useOptions(spec: LookupSpec): ComboOption[] {
  const q = useLookup(spec.resource, spec.value, true);
  return (q.data?.options ?? []).filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label }));
}

export function requirementCols(services: ComboOption[], uoms: ComboOption[]): GridCol[] {
  return [
    {
      key: 'serviceId',
      label: 'Service',
      kind: 'pick',
      options: services,
      required: true,
      width: '28%',
      minWidth: '13rem',
    },
    { key: 'requirementDescription', label: 'What is needed', width: '26%', minWidth: '12rem' },
    {
      key: 'estimatedQuantity',
      label: 'Quantity',
      kind: 'number',
      required: true,
      width: '7rem',
      minWidth: '6.5rem',
    },
    {
      key: 'unitOfMeasure',
      label: 'Unit',
      kind: 'pick',
      options: uoms,
      required: true,
      width: '10rem',
      minWidth: '9rem',
    },
    { key: 'expectedDate', label: 'Needed on', kind: 'date', width: '10.5rem', minWidth: '10rem' },
  ];
}
/** The narrowest the requirements grid gets before it scrolls sideways (sum of the column minimums). */
export const REQUIREMENT_GRID_MIN = 880;

/**
 * Requirement line checks as validation rules (`lines.<i>`), skipping untouched blank lines; the index
 * is the line's place in the grid, so the error summary link reaches the right line.
 */
function requirementRules(rows: GridValue[], cols: GridCol[]): Rules {
  const out: Rules = {};
  rows.forEach((r, i) => {
    if (!isFilled(r)) return;
    const m = checkLines([r], cols, ['estimatedQuantity'])[0];
    if (m) out[`lines.${i}`] = `Service line ${i + 1}: ${m.charAt(0).toLowerCase()}${m.slice(1)}`;
  });
  return out;
}
const isFilled = (r: GridValue) =>
  Object.entries(r).some(([k, v]) => k !== 'estimatedQuantity' && String(v ?? '').trim());
export const blankRequirement: GridValue = {
  serviceId: '',
  requirementDescription: '',
  estimatedQuantity: '1',
  unitOfMeasure: '',
  expectedDate: '',
};
/** Requirement keys the grid does not show; sent as null (CreateEnquiryRequirementRequest). */
export const requirementNulls = {
  transportMode: null,
  originLocation: null,
  destinationLocation: null,
  cargoRequirements: null,
  warehouseRequirements: null,
  remarks: null,
};

type Who = 'customer' | 'prospect';
const WHO = [
  { value: 'customer', label: 'Existing customer' },
  { value: 'prospect', label: 'New prospect' },
] as const;

/** The contact picker and the three contact fields, shared by new and edit. */
interface ContactState {
  contactId: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
}
function ContactFields<T extends ContactState>({
  contacts,
  h,
  setH,
  error,
}: {
  contacts: Contact[];
  h: T;
  setH: Dispatch<SetStateAction<T>>;
  error?: (name: string) => string | undefined;
}) {
  const set = (k: 'contactPerson' | 'contactEmail' | 'contactPhone') => (v: string) =>
    setH((o) => ({ ...o, [k]: v }));
  return (
    <>
      {contacts.length ? (
        <SelectField
          label="Contact"
          name="contactId"
          className={fullRow}
          value={h.contactId}
          onChange={(e) => {
            const k = contacts.find((x) => x.id === e.target.value);
            setH((o) => ({
              ...o,
              contactId: e.target.value,
              contactPerson: k?.fullName ?? '',
              contactEmail: k?.email ?? '',
              contactPhone: k?.mobile || k?.phone || '',
            }));
          }}
          options={[
            { value: '', label: 'Someone else (type below)' },
            ...contacts.map((k) => ({
              value: k.id,
              label: `${k.fullName}${k.jobTitle ? ` · ${k.jobTitle}` : ''}${k.isPrimary ? ' (primary)' : ''}`,
            })),
          ]}
        />
      ) : null}
      <TextField
        label="Contact person"
        name="contactPerson"
        value={h.contactPerson}
        error={error?.('contactPerson')}
        onChange={(e) => set('contactPerson')(e.target.value)}
      />
      <TextField
        label="Contact email"
        name="contactEmail"
        type="email"
        value={h.contactEmail}
        onChange={(e) => set('contactEmail')(e.target.value)}
      />
      <TextField
        label="Contact phone"
        name="contactPhone"
        type="tel"
        value={h.contactPhone}
        onChange={(e) => set('contactPhone')(e.target.value)}
      />
    </>
  );
}

/**
 * New enquiry as a full page (OP002, POST /enquiries/enhanced) in the standard document layout:
 * 1 Customer (existing customer or new prospect) · 2 Details · 3 Services requested · 4 Follow-up, with
 * source, enquiry type and branch under "More details". The enquiry number is assigned automatically.
 * Enquiries have no draft status (they start Open), so the footer has one save action.
 */
export function NewEnquiryPage() {
  const can = useComCan();
  const principal = useSession().principal;
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('enquiry.manage');
  const services = useOptions(SERVICE);
  const uoms = useOptions({ resource: 'uoms', value: 'code' });
  const [who, setWho] = useState<Who>('customer');
  const prospect = who === 'prospect';
  const [h, setH] = useState(() => ({
    enquiryDate: today(),
    customerId: '',
    contactId: '',
    prospectName: '',
    companyName: '',
    sourceId: '',
    enquiryTypeId: '',
    pipelineId: '',
    subject: '',
    description: '',
    contactPerson: '',
    contactEmail: '',
    contactPhone: '',
    requiredByDate: '',
    nextAction: '',
    nextFollowUpDate: '',
    branchId: readLastBranch(principal?.userId ?? ''),
  }));
  const cols = requirementCols(services, uoms);
  const [rows, setRows] = useState<GridValue[]>(() => [{ ...blankRequirement }]);
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  const text = (k: keyof typeof h, label: string, extra: Record<string, unknown> = {}) => (
    <TextField
      label={label}
      name={k}
      value={h[k]}
      onChange={(e) => set(k)(e.target.value)}
      error={v.error(k)}
      {...extra}
    />
  );

  const customer = useCustomerDetail(prospect ? '' : h.customerId, allowed);
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const k = primaryContact(customer.contacts);
    setH((o) => ({
      ...o,
      contactId: k?.id ?? '',
      contactPerson: k?.fullName ?? '',
      contactEmail: k?.email ?? '',
      contactPhone: k?.mobile || k?.phone || '',
    }));
  }

  // The form's checks, per field so they show as you go and in the error summary (UX-008-A).
  const rules: Rules = {
    customerId: !prospect && !h.customerId && 'Choose the customer, or switch to “New prospect”.',
    prospectName:
      prospect &&
      !h.prospectName.trim() &&
      !h.contactPerson.trim() &&
      'Enter the prospect or the contact person.',
    subject: !h.subject.trim() && 'Enter a subject.',
    ...requirementRules(rows, cols),
  };
  const v = useFormValidation(rules, { serverError: write.error });
  const dirty = useDirty({ who, h, rows });
  const lineErrors: Record<number, string> = {};
  rows.forEach((_, i) => {
    const m = v.error(`lines.${i}`);
    if (m) lineErrors[i] = m;
  });

  const save = () => {
    if (write.isPending) return;
    if (!v.validate()) return;
    const filled = rows.filter(isFilled);
    rememberBranch(principal?.userId ?? '', h.branchId);
    mutateNumbered(
      write,
      'ENQ',
      (n) => ({
        method: 'post',
        path: `${COM}/enquiries/enhanced`,
        body: {
          enquiryNumber: n,
          enquiryDate: h.enquiryDate,
          customerId: prospect ? null : h.customerId,
          isProspect: prospect,
          prospectName: prospect ? nul(h.prospectName) : null,
          companyName: prospect ? nul(h.companyName) : null,
          sourceId: nul(h.sourceId),
          enquiryTypeId: nul(h.enquiryTypeId),
          pipelineId: nul(h.pipelineId),
          nextAction: nul(h.nextAction),
          nextFollowUpDate: nul(h.nextFollowUpDate),
          servicePackageId: null,
          contactPerson: nul(h.contactPerson),
          contactEmail: nul(h.contactEmail),
          contactPhone: nul(h.contactPhone),
          subject: h.subject.trim(),
          description: nul(h.description),
          requiredByDate: nul(h.requiredByDate),
          assignedUserId: null,
          branchId: nul(h.branchId),
          requirements: filled.length
            ? toLines(filled, cols).map((l) => ({ ...requirementNulls, ...l }))
            : null,
        },
      }),
      {
        onSuccess: (r) => {
          const e = r as unknown as Enquiry | undefined;
          toast({ title: 'Enquiry saved' });
          if (e?.duplicateWarning) toast({ title: e.duplicateWarning });
          if (e?.id) void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } });
        },
      },
    );
  };

  // Ctrl/⌘+S, Ctrl/⌘+Enter and Esc come from the footer; Alt+N still adds a line.
  useFormShortcuts({ onAddLine: () => setRows((r) => [...r, { ...blankRequirement }]) });

  const crumbs = [{ label: 'Enquiries', to: '/crm/enquiries' }];
  if (!allowed)
    return (
      <div>
        <PageHeader title="New enquiry" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to create enquiries" />
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="New enquiry" crumbs={crumbs} />
      <DocumentForm
        aria-label="New enquiry"
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save enquiry', submit: true, busy: write.isPending }}
              cancel={{ to: '/crm/enquiries' }}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              summary={
                <span className="text-fg-muted">
                  {rows.length} {rows.length === 1 ? 'service' : 'services'} requested
                </span>
              }
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          <FormRow label="Enquiry from" full>
            <Segmented
              label="Enquiry from"
              value={who}
              onChange={setWho}
              options={WHO}
              className="md:w-[calc(50%-0.625rem)]"
            />
          </FormRow>
          {prospect ? (
            <>
              {text('prospectName', 'Prospect name', { required: true })}
              {text('companyName', 'Company')}
            </>
          ) : (
            <>
              <CustomerPick
                required
                value={h.customerId}
                error={v.error('customerId')}
                onChange={set('customerId')}
              />
              {customer.data ? (
                <div className={fullRow}>
                  <CustomerCard c={customer.data} />
                </div>
              ) : null}
            </>
          )}
          <ContactFields contacts={prospect ? [] : customer.contacts} h={h} setH={setH} error={v.error} />
        </NumberedSection>

        <NumberedSection title="Details">
          <AutoNumberField label="Enquiry number" />
          <DateField
            label="Enquiry date"
            name="enquiryDate"
            required
            value={h.enquiryDate}
            onChange={set('enquiryDate')}
          />
          {text('subject', 'Subject', {
            required: true,
            placeholder: 'e.g. Pallet storage for Q1',
            className: fullRow,
          })}
          <TextareaField
            label="Description"
            name="description"
            rows={3}
            value={h.description}
            onChange={(e) => set('description')(e.target.value)}
          />
          <DateField
            label="Needed by"
            name="requiredByDate"
            value={h.requiredByDate}
            onChange={set('requiredByDate')}
          />
          <LookupPick
            label="Pipeline"
            name="pipelineId"
            spec={PIPELINE}
            value={h.pipelineId}
            onChange={set('pipelineId')}
            hint="Needed to move it through stages."
          />
        </NumberedSection>

        <NumberedSection
          wide
          title="Services requested"
          description="What the customer asked for. Prices are added on the quotation."
        >
          <LineGrid
            caption="Services requested"
            cols={cols}
            rows={rows}
            blank={blankRequirement}
            errors={lineErrors}
            listErrors={false}
            minWidth={REQUIREMENT_GRID_MIN}
            addLabel="Add new row"
            onChange={setRows}
          />
        </NumberedSection>

        <NumberedSection title="Follow-up">
          {text('nextAction', 'Next action', { placeholder: 'e.g. Site visit' })}
          <DateField
            label="Follow up on"
            name="nextFollowUpDate"
            value={h.nextFollowUpDate}
            onChange={set('nextFollowUpDate')}
          />
        </NumberedSection>

        <MoreDetails summary="Source, enquiry type and branch">
          <LookupPick
            label="Source"
            name="sourceId"
            spec={SOURCE}
            value={h.sourceId}
            onChange={set('sourceId')}
          />
          <LookupPick
            label="Enquiry type"
            name="enquiryTypeId"
            spec={ENQ_TYPE}
            value={h.enquiryTypeId}
            onChange={set('enquiryTypeId')}
          />
          <LookupPick
            label="Branch"
            name="branchId"
            spec={BRANCH}
            value={h.branchId}
            onChange={set('branchId')}
            hint="Remembered for your next enquiry."
          />
        </MoreDetails>
      </DocumentForm>
    </div>
  );
}

/**
 * ENQ-EDIT-1 — edit an enquiry on one screen with one Save: the header fields UpdateEnquiryRequest
 * accepts (contact, subject, description, needed by, branch), a read-only summary of what cannot change
 * after saving, the saved services (locked: no update/delete endpoint, API-ISS-027) and a grid for new
 * services. Save sends PUT /enquiries/{id} when the header changed, then POST /requirements per new row
 * (see enquiry-edit-save.ts).
 */
export function EditEnquiryPage() {
  const { id } = useParams({ strict: false });
  const eid = String(id ?? '');
  const can = useComCan();
  const allowed = can('enquiry.manage');
  const self = comPath('enquiries', eid);
  const q = useComGet<Enquiry>(`${self}/enhanced`, !!eid && can('enquiry.view'));
  const crumbs = [{ label: 'Enquiries', to: '/crm/enquiries' }];
  if (!allowed)
    return (
      <div>
        <PageHeader title="Edit enquiry" crumbs={crumbs} />
        <StatusMessage kind="denied" title="You do not have permission to change enquiries" />
      </div>
    );
  if (q.error)
    return (
      <div>
        <PageHeader title="Edit enquiry" crumbs={crumbs} />
        <ErrorNote error={q.error} />
      </div>
    );
  if (!q.data || q.data.id !== eid) return <StatusMessage kind="loading" title="Loading enquiry…" />;
  // Keyed by id, not stamp: after a partial save the reloaded enquiry must not wipe the unsaved rows.
  return <EnquiryEditForm key={q.data.id} e={q.data} self={self} />;
}

interface EditHeader {
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  subject: string;
  description: string;
  requiredByDate: string;
  branchId: string;
}
const headerOf = (e: Enquiry): EditHeader => ({
  contactPerson: e.contactPerson ?? '',
  contactEmail: e.contactEmail ?? '',
  contactPhone: e.contactPhone ?? '',
  subject: e.subject,
  description: e.description ?? '',
  requiredByDate: e.requiredByDate?.slice(0, 10) ?? '',
  branchId: e.branchId ?? '',
});
/** UpdateEnquiryRequest without its stamp; the owner is kept as it is. */
const headerBody = (h: EditHeader, e: Enquiry) => ({
  contactPerson: nul(h.contactPerson),
  contactEmail: nul(h.contactEmail),
  contactPhone: nul(h.contactPhone),
  subject: h.subject.trim(),
  description: nul(h.description),
  requiredByDate: nul(h.requiredByDate),
  assignedUserId: e.assignedUserId,
  branchId: nul(h.branchId),
});

function EnquiryEditForm({ e, self }: { e: Enquiry; self: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const services = useOptions(SERVICE);
  const uoms = useOptions({ resource: 'uoms', value: 'code' });
  const cols = requirementCols(services, uoms);
  const sourceNames = useNames(SOURCE);
  const typeNames = useNames(ENQ_TYPE);
  const pipelineNames = useNames(PIPELINE);
  const [h, setH] = useState({ contactId: '', ...headerOf(e) });
  const [rows, setRows] = useState<GridValue[]>(() => [{ ...blankRequirement }]);
  const [progress, setProgress] = useState<{ step: number; total: number }>();
  const [failure, setFailure] = useState<{ error: unknown; message: string }>();
  const [done, setDone] = useState(false);
  const saving = !!progress;
  const customer = useCustomerDetail(e.customerId ?? '', !!e.customerId);
  const v = useFormValidation(
    { subject: !h.subject.trim() && 'Enter a subject.', ...requirementRules(rows, cols) },
    { serverError: failure?.error },
  );
  const dirty = useDirty({ h, rows });
  const lineErrors: Record<number, string> = {};
  rows.forEach((_, i) => {
    const m = v.error(`lines.${i}`);
    if (m) lineErrors[i] = m;
  });
  const saved = e.requirements ?? [];

  const save = async () => {
    if (saving) return;
    if (!v.validate()) return;
    setFailure(undefined);
    // Compared with the enquiry as last loaded, so a retry after a partial save skips a saved header.
    const header = headerBody(h, e);
    const changed = JSON.stringify(header) !== JSON.stringify(headerBody(headerOf(e), e));
    const filled = rows.map((r, i) => ({ r, i })).filter((x) => isFilled(x.r));
    const lines = toLines(
      filled.map((x) => x.r),
      cols,
    ).map((l) => ({ ...requirementNulls, ...l }));
    const result = await saveEnquiryEdit(
      { header: changed ? header : null, rows: lines, stamp: e.concurrencyStamp },
      {
        putHeader: (body) => api.put<{ concurrencyStamp?: unknown }>(self, body),
        addRequirement: (body, stamp) =>
          api.post(withQuery(`${self}/requirements`, { concurrencyStamp: stamp }), body),
        latestStamp: async () => (await api.get<Enquiry>(`${self}/enhanced`)).concurrencyStamp,
      },
      (step, total) => setProgress({ step, total }),
    );
    setProgress(undefined);
    void qc.invalidateQueries({ queryKey: comKey });
    if (result.ok) {
      setDone(true);
      toast({ title: 'Enquiry saved' });
      void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } });
      return;
    }
    // Rows saved before the failure now show in the locked list; the rest stay in the grid.
    const savedIdx = new Set(filled.slice(0, result.rowsSaved).map((x) => x.i));
    const left = rows.filter((_, i) => !savedIdx.has(i));
    setRows(left.length ? left : [{ ...blankRequirement }]);
    const parts: string[] = [];
    if (result.headerSaved) parts.push('Details saved.');
    if (result.rowsSaved)
      parts.push(`${result.rowsSaved} ${result.rowsSaved === 1 ? 'service' : 'services'} saved.`);
    if (result.failedRow == null) parts.push('The details could not be saved; no services were added.');
    else {
      const row = filled[result.failedRow]!.r;
      const name = services.find((o) => o.value === row.serviceId)?.label ?? 'service';
      const at = left.indexOf(row) + 1;
      parts.push(`New service row ${at} (${name}) could not be saved. It is still in the grid — save again.`);
    }
    setFailure({ error: result.error, message: parts.join(' ') });
  };

  useFormShortcuts({ onAddLine: () => setRows((r) => [...r, { ...blankRequirement }]) });

  const party = e.customerName ?? e.prospectName ?? e.companyName ?? '—';
  const title = `Edit ${e.enquiryNumber}`;
  const name = (m: Record<string, string>, id: string | null) => (id ? (m[id] ?? id) : '—');
  const fixed = "Can't be changed after saving yet";
  const newCount = rows.filter(isFilled).length;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={title}
        crumbs={[
          { label: 'Enquiries', to: '/crm/enquiries' },
          { label: e.enquiryNumber, to: `/crm/enquiries/${e.id}` },
        ]}
      />
      <DocumentForm
        aria-label={title}
        className={numberedForm}
        {...v.formProps}
        errorSummary={v.summary}
        onSubmit={(ev) => {
          ev.preventDefault();
          void save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {failure ? (
              <div role="alert" className="space-y-2">
                <p className="text-body-s font-medium">{failure.message}</p>
                <ErrorNote error={failure.error} />
              </div>
            ) : null}
            <FormFooter
              dirty={dirty && !done}
              saveDraft={{
                label: progress ? `Saving ${progress.step} of ${progress.total}…` : 'Save changes',
                submit: true,
                busy: saving,
              }}
              cancel={{ to: '/crm/enquiries/$id', params: { id: e.id } }}
              extra={<ShortcutsButton shortcuts={DOCUMENT_SHORTCUTS} />}
              summary={
                <span className="text-fg-muted">
                  {saved.length} saved · {newCount} new {newCount === 1 ? 'service' : 'services'}
                </span>
              }
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          <ReadOnlyField
            label={e.isProspect ? 'Prospect' : 'Customer'}
            value={e.customerCode && e.customerName ? `${e.customerCode} · ${e.customerName}` : party}
            hint={fixed}
            className={fullRow}
          />
          <ContactFields contacts={customer.contacts} h={h} setH={setH} />
        </NumberedSection>
        <NumberedSection title="Details">
          <AutoNumberField label="Enquiry number" value={e.enquiryNumber} />
          <TextField
            label="Subject"
            name="subject"
            className={fullRow}
            required
            error={v.error('subject')}
            value={h.subject}
            onChange={(ev) => setH((o) => ({ ...o, subject: ev.target.value }))}
          />
          <TextareaField
            label="Description"
            name="description"
            rows={3}
            value={h.description}
            onChange={(ev) => setH((o) => ({ ...o, description: ev.target.value }))}
          />
          <DateField
            label="Needed by"
            name="requiredByDate"
            value={h.requiredByDate}
            onChange={(x) => setH((o) => ({ ...o, requiredByDate: x }))}
          />
          <LookupPick
            label="Branch"
            name="branchId"
            spec={BRANCH}
            value={h.branchId}
            onChange={(x) => setH((o) => ({ ...o, branchId: x }))}
          />
          <ReadOnlyField label="Source" value={name(sourceNames, e.sourceId)} hint={fixed} />
          <ReadOnlyField label="Enquiry type" value={name(typeNames, e.enquiryTypeId)} hint={fixed} />
          <ReadOnlyField label="Pipeline" value={name(pipelineNames, e.pipelineId)} hint={fixed} />
        </NumberedSection>
        <NumberedSection
          wide
          title="Services requested"
          description="Add new services in the grid; they are saved with the rest of the changes."
        >
          {saved.length ? (
            <div className={clsx(fullRow, 'space-y-2')}>
              <DataTable
                caption="Saved services"
                rows={saved}
                rowKey={(r) => r.id}
                emptyTitle="No services yet"
                columns={[
                  {
                    key: 's',
                    header: 'Service',
                    cell: (r) => `${d(r.serviceCode)} · ${d(r.serviceName)}`,
                  },
                  { key: 'w', header: 'What is needed', cell: (r) => d(r.requirementDescription) },
                  { key: 'q', header: 'Quantity', cell: (r) => `${r.estimatedQuantity} ${r.unitOfMeasure}` },
                  { key: 'e', header: 'Needed on', hideOnMobile: true, cell: (r) => day(r.expectedDate) },
                ]}
              />
              <p className="text-body-s text-fg-muted">
                Changing or removing saved services isn&apos;t available yet.
              </p>
            </div>
          ) : null}
          <LineGrid
            caption="New services"
            cols={cols}
            rows={rows}
            blank={blankRequirement}
            errors={lineErrors}
            listErrors={false}
            minWidth={REQUIREMENT_GRID_MIN}
            addLabel="Add new row"
            onChange={setRows}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
