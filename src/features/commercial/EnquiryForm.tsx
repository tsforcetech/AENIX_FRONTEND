import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { ComboOption } from '@/shared/ui/Combobox';
import { SelectField, TextField, TextareaField } from '@/shared/ui/Field';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { useToast } from '@/shared/ui/Toast';
import { Button, ButtonLink } from '@/shared/ui/Button';
import { Card, CardBody, CardHeader } from '@/shared/ui/Card';
import { PageHeader } from '@/shared/ui/PageHeader';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { Kbd, MOD, StickyActionBar, useFormShortcuts } from '@/shared/ui/shortcuts';
import { ErrorNote } from '@/features/master-data/master-ui';
import { CustomerCard, useCustomerDetail } from './PricedLines';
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
  COM,
  CUSTOMER,
  ENQ_TYPE,
  PIPELINE,
  SERVICE,
  SOURCE,
  nul,
  today,
  useComCan,
  useComWrite,
  type Enquiry,
} from './commercial-api';

/** Active options of a lookup for grid pickers. */
export function useOptions(spec: LookupSpec): ComboOption[] {
  const q = useLookup(spec.resource, spec.value, true);
  return (q.data?.options ?? []).filter((o) => !o.inactive).map((o) => ({ value: o.value, label: o.label }));
}

export function requirementCols(services: ComboOption[], uoms: ComboOption[]): GridCol[] {
  return [
    { key: 'serviceId', label: 'Service', kind: 'pick', options: services, required: true, width: '26%' },
    { key: 'requirementDescription', label: 'What is needed', width: '26%' },
    { key: 'estimatedQuantity', label: 'Quantity', kind: 'number', required: true },
    { key: 'unitOfMeasure', label: 'Unit', kind: 'pick', options: uoms, required: true },
    { key: 'expectedDate', label: 'Needed on', kind: 'date' },
  ];
}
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

/**
 * New enquiry as a full page (OP002, POST /enquiries/enhanced), laid out like the prototype: who is asking
 * (customer with contact picker, or a new prospect), what and when, the services requested, and follow-up.
 * The enquiry number is assigned automatically.
 */
export function NewEnquiryPage() {
  const can = useComCan();
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const allowed = can('enquiry.manage');
  const services = useOptions(SERVICE);
  const uoms = useOptions({ resource: 'uoms', value: 'code' });
  const [prospect, setProspect] = useState(false);
  const [h, setH] = useState({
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
  });
  const cols = requirementCols(services, uoms);
  const [rows, setRows] = useState<GridValue[]>(() => [{ ...blankRequirement }]);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const [filledFor, setFilledFor] = useState('');
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  const text = (k: keyof typeof h, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={h[k]} onChange={(e) => set(k)(e.target.value)} {...extra} />
  );

  const customer = useCustomerDetail(prospect ? '' : h.customerId, allowed);
  const c = customer.data;
  if (c && filledFor !== c.id) {
    setFilledFor(c.id);
    const k = customer.contacts.find((x) => x.isPrimary) ?? customer.contacts[0];
    setH((o) => ({
      ...o,
      contactId: k?.id ?? '',
      contactPerson: k?.fullName ?? '',
      contactEmail: k?.email ?? '',
      contactPhone: k?.mobile || k?.phone || '',
    }));
  }

  const save = () => {
    if (write.isPending) return;
    setProblem(undefined);
    if (!prospect && !h.customerId) return setProblem('Choose the customer, or tick "New prospect".');
    if (prospect && !h.prospectName.trim() && !h.contactPerson.trim())
      return setProblem('Enter the prospect or the contact person.');
    if (!h.subject.trim()) return setProblem('Enter a subject.');
    const filled = rows.filter((r) =>
      Object.entries(r).some(([k, v]) => k !== 'estimatedQuantity' && String(v ?? '').trim()),
    );
    const errs = checkLines(filled, cols, ['estimatedQuantity']);
    setErrors(errs);
    if (Object.keys(errs).length) return setProblem('Check the services requested.');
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
          branchId: null,
          requirements: filled.length
            ? toLines(filled, cols).map((l) => ({ ...requirementNulls, ...l }))
            : null,
        },
      }),
      {
        onSuccess: (r) => {
          const e = r as unknown as Enquiry | undefined;
          toast({ title: 'Enquiry created' });
          if (e?.duplicateWarning) toast({ title: e.duplicateWarning });
          if (e?.id) void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } });
        },
      },
    );
  };

  useFormShortcuts({
    onSave: save,
    onPrimary: save,
    onAddLine: () => setRows((r) => [...r, { ...blankRequirement }]),
  });

  if (!allowed)
    return (
      <div>
        <PageHeader title="New enquiry" crumbs={[{ label: 'Enquiries', to: '/crm/enquiries' }]} />
        <StatusMessage kind="denied" title="You do not have permission to create enquiries" />
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="New enquiry"
        crumbs={[{ label: 'Enquiries', to: '/crm/enquiries' }]}
        description="A customer or prospect asking for services. Convert it to a quotation when it is ready to price."
      />
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Card>
          <CardHeader title="Customer & contact" />
          <CardBody className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex items-center gap-2 text-body-s sm:col-span-2 lg:col-span-3">
              <input type="checkbox" checked={prospect} onChange={(e) => setProspect(e.target.checked)} />
              New prospect (not on file yet)
            </label>
            {prospect ? (
              <>
                {text('prospectName', 'Prospect name', { required: true })}
                {text('companyName', 'Company')}
              </>
            ) : (
              <div className="space-y-3 sm:col-span-2 lg:col-span-3">
                <LookupPick
                  label="Customer"
                  spec={CUSTOMER}
                  required
                  value={h.customerId}
                  onChange={set('customerId')}
                />
                <CustomerCard c={customer.data} />
              </div>
            )}
            {!prospect && customer.contacts.length ? (
              <SelectField
                label="Contact"
                value={h.contactId}
                onChange={(e) => {
                  const k = customer.contacts.find((x) => x.id === e.target.value);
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
                  ...customer.contacts.map((k) => ({
                    value: k.id,
                    label: `${k.fullName}${k.jobTitle ? ` · ${k.jobTitle}` : ''}${k.isPrimary ? ' (primary)' : ''}`,
                  })),
                ]}
              />
            ) : null}
            {text('contactPerson', 'Contact person')}
            {text('contactEmail', 'Contact email', { type: 'email' })}
            {text('contactPhone', 'Contact phone', { type: 'tel' })}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Enquiry details" />
          <CardBody className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <AutoNumberField label="Enquiry number" />
            {text('enquiryDate', 'Enquiry date', { type: 'date', required: true })}
            {text('requiredByDate', 'Needed by', { type: 'date' })}
            <div className="sm:col-span-2 lg:col-span-3">
              {text('subject', 'Subject', { required: true, placeholder: 'e.g. Pallet storage for Q1' })}
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <TextareaField
                label="Description"
                rows={3}
                value={h.description}
                onChange={(e) => set('description')(e.target.value)}
              />
            </div>
            <LookupPick
              label="Pipeline"
              spec={PIPELINE}
              value={h.pipelineId}
              onChange={set('pipelineId')}
              hint="Needed to move it through stages."
            />
            <LookupPick label="Source" spec={SOURCE} value={h.sourceId} onChange={set('sourceId')} />
            <LookupPick
              label="Enquiry type"
              spec={ENQ_TYPE}
              value={h.enquiryTypeId}
              onChange={set('enquiryTypeId')}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Services requested"
            description="What the customer asked for. Prices are added on the quotation."
          />
          <CardBody>
            <LineGrid
              caption="Services requested"
              cols={cols}
              rows={rows}
              blank={blankRequirement}
              errors={errors}
              onChange={setRows}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Follow-up" />
          <CardBody className="grid gap-5 sm:grid-cols-2">
            {text('nextAction', 'Next action', { placeholder: 'e.g. Site visit' })}
            {text('nextFollowUpDate', 'Follow up on', { type: 'date' })}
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
              <span className="text-fg-muted">{rows.length} service(s) requested</span>
              <span className="hidden items-center gap-1 text-caption text-fg-muted md:flex">
                <Kbd>{MOD}</Kbd>+<Kbd>S</Kbd> save
              </span>
            </p>
          }
        >
          <ButtonLink to="/crm/enquiries" variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" busy={write.isPending}>
            Create enquiry
          </Button>
        </StickyActionBar>
      </form>
    </div>
  );
}
