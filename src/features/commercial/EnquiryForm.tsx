import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { ComboOption } from '@/shared/ui/Combobox';
import { TextField, TextareaField } from '@/shared/ui/Field';
import { useToast } from '@/shared/ui/Toast';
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
import { DocDialog } from '@/features/ops-warehouse/WhForms';
import {
  COM,
  CUSTOMER,
  ENQ_TYPE,
  PIPELINE,
  SERVICE,
  SOURCE,
  nul,
  today,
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

/** POST /enquiries/enhanced (CEE:62-76) — customer or prospect, pipeline, source, requirements. */
export function EnquiryForm({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const write = useComWrite();
  const services = useOptions(SERVICE);
  const uoms = useOptions({ resource: 'uoms', value: 'code' });
  const [prospect, setProspect] = useState(false);
  const [h, setH] = useState({
    enquiryNumber: '',
    enquiryDate: today(),
    customerId: '',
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
  const [rows, setRows] = useState<GridValue[]>([]);
  const [errors, setErrors] = useState<Record<number, string>>();
  const [problem, setProblem] = useState<string>();
  const set = (k: keyof typeof h) => (v: string) => setH((x) => ({ ...x, [k]: v }));
  const text = (k: keyof typeof h, label: string, extra: Record<string, unknown> = {}) => (
    <TextField label={label} value={h[k]} onChange={(e) => set(k)(e.target.value)} {...extra} />
  );
  return (
    <DocDialog
      open
      onClose={() => {
        write.reset();
        onClose();
      }}
      title="New enquiry"
      description="A customer or prospect asking for services. You can add the requirements now or later."
      submitLabel="Create enquiry"
      pending={write.isPending}
      error={write.error}
      problem={problem}
      onSubmit={() => {
        setProblem(undefined);
        if (!h.enquiryNumber.trim()) return setProblem('Enter the enquiry number.');
        if (!h.subject.trim()) return setProblem('Enter a subject.');
        if (!prospect && !h.customerId) return setProblem('Choose the customer, or tick "New prospect".');
        if (prospect && !h.prospectName.trim() && !h.contactPerson.trim())
          return setProblem('Enter the prospect or the contact person.');
        const errs = checkLines(rows, cols, ['estimatedQuantity']);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        write.mutate(
          {
            method: 'post',
            path: `${COM}/enquiries/enhanced`,
            body: {
              enquiryNumber: h.enquiryNumber.trim(),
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
              requirements: rows.length
                ? toLines(rows, cols).map((l) => ({ ...requirementNulls, ...l }))
                : null,
            },
          },
          {
            onSuccess: (r) => {
              const e = r as unknown as Enquiry | undefined;
              toast({ title: 'Enquiry created' });
              if (e?.duplicateWarning) toast({ title: e.duplicateWarning });
              onClose();
              if (e?.id) void navigate({ to: '/crm/enquiries/$id', params: { id: e.id } });
            },
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {text('enquiryNumber', 'Enquiry number', {
          required: true,
          hint: 'Your reference, e.g. ENQ-2026-001.',
        })}
        {text('enquiryDate', 'Enquiry date', { type: 'date', required: true })}
        <label className="flex items-center gap-2 pt-7 text-body-s">
          <input type="checkbox" checked={prospect} onChange={(e) => setProspect(e.target.checked)} />
          New prospect (not on file yet)
        </label>
        {prospect ? (
          <>
            {text('prospectName', 'Prospect name')}
            {text('companyName', 'Company')}
          </>
        ) : (
          <LookupPick
            label="Customer"
            spec={CUSTOMER}
            required
            value={h.customerId}
            onChange={set('customerId')}
          />
        )}
        <div className="sm:col-span-3">{text('subject', 'Subject', { required: true })}</div>
        {text('contactPerson', 'Contact person')}
        {text('contactEmail', 'Contact email', { type: 'email' })}
        {text('contactPhone', 'Contact phone')}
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
        {text('requiredByDate', 'Needed by', { type: 'date' })}
        {text('nextAction', 'Next action')}
        {text('nextFollowUpDate', 'Follow up on', { type: 'date' })}
        <div className="sm:col-span-3">
          <TextareaField
            label="Description"
            rows={2}
            value={h.description}
            onChange={(e) => set('description')(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <h3 className="text-body font-semibold">Services requested</h3>
        <LineGrid
          caption="Services requested"
          cols={cols}
          rows={rows}
          blank={blankRequirement}
          errors={errors}
          onChange={setRows}
        />
      </div>
    </DocDialog>
  );
}
