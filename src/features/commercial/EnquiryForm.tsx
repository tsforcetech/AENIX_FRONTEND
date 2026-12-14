import { useNavigate, useParams } from '@tanstack/react-router';
import { useState, type Dispatch, type SetStateAction } from 'react';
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
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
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
  comPath,
  nul,
  today,
  useComCan,
  useComGet,
  useComWrite,
  type Enquiry,
} from './commercial-api';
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
 * Edit an enquiry (PUT /enquiries/{id}, UpdateEnquiryRequest): the contact, subject, description and
 * needed-by date. The customer, owner and branch are kept as they are.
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
  return <EnquiryEditForm key={q.data.concurrencyStamp} e={q.data} self={self} />;
}

function EnquiryEditForm({ e, self }: { e: Enquiry; self: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const [h, setH] = useState({
    contactId: '',
    contactPerson: e.contactPerson ?? '',
    contactEmail: e.contactEmail ?? '',
    contactPhone: e.contactPhone ?? '',
    subject: e.subject,
    description: e.description ?? '',
    requiredByDate: e.requiredByDate?.slice(0, 10) ?? '',
  });
  const customer = useCustomerDetail(e.customerId ?? '', !!e.customerId);
  const v = useFormValidation(
    { subject: !h.subject.trim() && 'Enter a subject.' },
    { serverError: write.error },
  );
  const dirty = useDirty(h);
  const back = () => void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } });
  const save = () => {
    if (write.isPending) return;
    if (!v.validate()) return;
    write.mutate(
      {
        method: 'put',
        path: self,
        body: {
          contactPerson: nul(h.contactPerson),
          contactEmail: nul(h.contactEmail),
          contactPhone: nul(h.contactPhone),
          subject: h.subject.trim(),
          description: nul(h.description),
          requiredByDate: nul(h.requiredByDate),
          assignedUserId: e.assignedUserId,
          branchId: e.branchId,
          concurrencyStamp: e.concurrencyStamp,
        },
      },
      {
        onSuccess: () => {
          toast({ title: 'Enquiry saved' });
          back();
        },
      },
    );
  };
  const party = e.customerName ?? e.prospectName ?? e.companyName ?? '—';
  const title = `Edit ${e.enquiryNumber}`;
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
          save();
        }}
        footer={
          <div className="mt-5 space-y-3">
            {write.error && !v.items.length ? <ErrorNote error={write.error} /> : null}
            <FormFooter
              dirty={dirty && !write.isSuccess}
              saveDraft={{ label: 'Save changes', submit: true, busy: write.isPending }}
              cancel={{ to: '/crm/enquiries/$id', params: { id: e.id } }}
            />
          </div>
        }
      >
        <NumberedSection title="Customer">
          <ReadOnlyField
            label={e.isProspect ? 'Prospect' : 'Customer'}
            value={e.customerCode && e.customerName ? `${e.customerCode} · ${e.customerName}` : party}
            hint="Who the enquiry is from cannot be changed."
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
            onChange={(v) => setH((o) => ({ ...o, requiredByDate: v }))}
          />
        </NumberedSection>
      </DocumentForm>
    </div>
  );
}
