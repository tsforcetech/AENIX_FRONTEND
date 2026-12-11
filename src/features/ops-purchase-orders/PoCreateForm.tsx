import { Plus } from 'lucide-react';
import { useState } from 'react';
import { contractFields, initialValues, toRequestBody, type FormValues } from '@/shared/contract/schema';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/Field';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { useToast } from '@/shared/ui/Toast';
import { ConflictNote, ErrorNote, isConflict, PickField } from '@/features/master-data/master-ui';
import { OpsFieldInput, opsValidate, todayValue } from '@/features/ops-shared/fields';
import type { LookupSpec } from '@/features/master-data/registry';
import { useJobGet, useJobs } from '@/features/ops-jobs/jobs-api';
import { newIdempotencyKey, type Row } from '@/features/ops-shared/ops-ui';
import { emptyPoLine, PoLineFields, poLineBody, validatePoLine } from './PoLineFields';
import { POS, usePoWrite } from './po-api';

/**
 * OP008 purchase-order creation.
 *   Direct      — POST /purchase-orders/direct (CreateDirectPurchaseOrderRequest); server requires PO number,
 *                 procurement purpose, an Active vendor and at least one line (ProcurementService.cs L564–L571).
 *   From vendor assignments — POST /purchase-orders/from-vendor-assignments; the job's Active assignments
 *                 with remaining quantity become lines priced from the assignment (L369–L446).
 * Vendor contact/address, commercial/payment terms and project need the party-detail and pricing
 * pickers; they are sent empty (the server treats them as optional) and can be set later on the draft.
 */
const DIRECT = 'CreateDirectPurchaseOrderRequest';
const FROM_VA = 'CreatePurchaseOrderFromVendorAssignmentsRequest';
const DIRECT_SHOWN = [
  'poDate',
  'vendorId',
  'currency',
  'procurementPurpose',
  'plannedServiceStartUtc',
  'plannedServiceEndUtc',
  'deliveryLocation',
  'vatCode',
  'remarks',
];
const FROM_VA_SHOWN = [
  'poDate',
  'plannedServiceStartUtc',
  'plannedServiceEndUtc',
  'deliveryLocation',
  'vatCode',
  'remarks',
];
export const VENDOR_LOOKUP: LookupSpec = { resource: 'vendors', value: 'id' };
export const CURRENCY_LOOKUP: LookupSpec = { resource: 'currencies', value: 'isoCode' };
export const PO_LOOKUPS: Record<string, LookupSpec> = { vendorId: VENDOR_LOOKUP, currency: CURRENCY_LOOKUP };
const NULLS = {
  vendorContactId: null,
  vendorAddressId: null,
  commercialTermsId: null,
  paymentTermsId: null,
};

function JobSelect({
  value,
  onChange,
  required,
  error,
}: {
  value: string;
  onChange: (id: string) => void;
  required?: boolean;
  error?: string;
}) {
  const jobs = useJobs({ search: '', status: 'All', page: 1, pageSize: 100 });
  return (
    <PickField
      searchable
      label="Job"
      required={required}
      error={error}
      placeholder={jobs.isPending ? 'Loading jobs…' : required ? 'Choose…' : 'No job (stand-alone purchase)'}
      hint={jobs.isError ? 'Job list unavailable for your account.' : undefined}
      options={(jobs.data?.items ?? []).map((j) => ({
        value: j.id,
        label: `${j.jobNumber} · ${j.customerName ?? j.customerCode ?? ''}`,
      }))}
      value={value}
      onChange={(v) => onChange(v)}
    />
  );
}

export function PoCreateForm({
  canDirect,
  canConvert,
  onDone,
}: {
  canDirect: boolean;
  canConvert: boolean;
  onDone: (id?: string) => void;
}) {
  const [mode, setMode] = useState<'direct' | 'assignments'>(canDirect ? 'direct' : 'assignments');
  return (
    <div className="space-y-5">
      {canDirect && canConvert ? (
        <SelectField
          label="Create from"
          options={[
            { value: 'direct', label: 'Direct purchase (enter lines)' },
            { value: 'assignments', label: 'Job vendor assignments' },
          ]}
          value={mode}
          onChange={(e) => setMode(e.target.value as 'direct' | 'assignments')}
        />
      ) : null}
      {mode === 'direct' ? <DirectForm onDone={onDone} /> : <FromAssignmentsForm onDone={onDone} />}
    </div>
  );
}

const today = () => todayValue('date');

function DirectForm({ onDone }: { onDone: (id?: string) => void }) {
  const toast = useToast();
  const write = usePoWrite();
  const all = contractFields(DIRECT);
  const fields = all.filter((f) => DIRECT_SHOWN.includes(f.name));
  const [idem] = useState(newIdempotencyKey);
  const [v, setV] = useState<FormValues>(() => ({ ...initialValues(all), poDate: today(), currency: 'AED' }));
  const [jobId, setJobId] = useState('');
  const [lines, setLines] = useState<FormValues[]>(() => [emptyPoLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, string>[]>([]);
  const [formError, setFormError] = useState<string>();
  const vendorId = typeof v.vendorId === 'string' ? v.vendorId : '';
  return (
    <form
      noValidate
      className="doc-form space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = opsValidate(fields, v);
        if (!vendorId) errs.vendorId = 'Choose a vendor';
        if (!String(v.procurementPurpose ?? '').trim())
          errs.procurementPurpose = 'Enter the procurement purpose';
        if (String(v.currency ?? '').trim().length !== 3) errs.currency = 'Enter a 3-letter currency code';
        const lerrs = lines.map(validatePoLine);
        const fe = lines.length ? undefined : 'Add at least one line.';
        setErrors(errs);
        setLineErrors(lerrs);
        setFormError(fe);
        if (fe || Object.keys(errs).length || lerrs.some((x) => Object.keys(x).length)) return;
        const body = toRequestBody(all, v, {
          ...NULLS,
          jobId: jobId || null,
          projectId: null,
          idempotencyKey: idem,
          lines: lines.map(poLineBody),
        });
        mutateNumbered(
          write,
          'PO',
          (n) => ({ method: 'post', path: `${POS}/direct`, body: { ...body, poNumber: n } }),
          {
            onSuccess: (created, n) => {
              toast({ title: `Purchase order ${n} created as draft` });
              onDone(typeof created?.id === 'string' ? created.id : undefined);
            },
          },
        );
      }}
    >
      <div className="max-w-2xl space-y-3.5">
        <AutoNumberField label="PO number" />
        {fields.map((f) => (
          <OpsFieldInput
            key={f.name}
            r={{ lookups: PO_LOOKUPS }}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            hint={f.name === 'vatCode' ? 'Tax code from pricing setup. Leave blank for no VAT.' : undefined}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
        <JobSelect value={jobId} onChange={setJobId} />
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Lines</legend>
        {lines.map((line, i) => (
          <div key={i} className="space-y-3 rounded-md border border-border-subtle p-3">
            <p className="text-caption font-semibold text-fg-muted">Line {i + 1}</p>
            <PoLineFields
              vendorId={vendorId}
              value={line}
              errors={lineErrors[i] ?? {}}
              onChange={(nv) => setLines((ls) => ls.map((x, j) => (j === i ? nv : x)))}
            />
            {lines.length > 1 ? (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                >
                  Remove
                </Button>
              </div>
            ) : null}
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          icon={<Plus aria-hidden="true" />}
          onClick={() => setLines((ls) => [...ls, emptyPoLine()])}
        >
          Add line
        </Button>
      </fieldset>
      {formError ? <StatusMessage kind="error" title={formError} /> : null}
      {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" busy={write.isPending}>
          Create draft PO
        </Button>
      </div>
    </form>
  );
}

function FromAssignmentsForm({ onDone }: { onDone: (id?: string) => void }) {
  const toast = useToast();
  const write = usePoWrite();
  const all = contractFields(FROM_VA);
  const fields = all.filter((f) => FROM_VA_SHOWN.includes(f.name));
  const [idem] = useState(newIdempotencyKey);
  const [v, setV] = useState<FormValues>(() => ({ ...initialValues(all), poDate: today() }));
  const [jobId, setJobId] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const assignments = useJobGet<Row[]>(jobId, '/vendor-assignments', !!jobId);
  const eligible = (assignments.data ?? []).filter(
    (a) => a.assignmentStatus === 'Active' && !a.futurePurchaseOrderId,
  );
  const vendorOf = (id: string) => eligible.find((a) => a.id === id)?.vendorId;
  return (
    <form
      noValidate
      className="doc-form space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = opsValidate(fields, v);
        if (!jobId) errs.jobId = 'Choose a job';
        if (!picked.length) errs.assignments = 'Choose at least one vendor assignment';
        else if (new Set(picked.map(vendorOf)).size > 1)
          errs.assignments = 'One purchase order covers one vendor. Choose assignments of the same vendor.';
        setErrors(errs);
        if (Object.keys(errs).length) return;
        const body = toRequestBody(all, v, {
          ...NULLS,
          vendorAssignmentIds: picked,
          idempotencyKey: idem,
        });
        mutateNumbered(
          write,
          'PO',
          (n) => ({ method: 'post', path: `${POS}/from-vendor-assignments`, body: { ...body, poNumber: n } }),
          {
            onSuccess: (created, n) => {
              toast({ title: `Purchase order ${n} created as draft` });
              onDone(typeof created?.id === 'string' ? created.id : undefined);
            },
          },
        );
      }}
    >
      <div className="max-w-2xl space-y-3.5">
        <AutoNumberField label="PO number" />
        <JobSelect
          required
          value={jobId}
          error={errors.jobId}
          onChange={(id) => {
            setJobId(id);
            setPicked([]);
          }}
        />
        {fields.map((f) => (
          <OpsFieldInput
            key={f.name}
            r={{}}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            hint={f.name === 'vatCode' ? 'Tax code from pricing setup. Leave blank for no VAT.' : undefined}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">Vendor assignments</legend>
        {!jobId ? (
          <p className="text-body-s text-fg-muted">Choose a job to see its active vendor assignments.</p>
        ) : assignments.error ? (
          <ErrorNote error={assignments.error} />
        ) : assignments.isPending ? (
          <StatusMessage kind="loading" title="Loading assignments…" />
        ) : !eligible.length ? (
          <p className="text-body-s text-fg-muted">
            This job has no active vendor assignment without a purchase order.
          </p>
        ) : (
          eligible.map((a) => {
            const id = String(a.id);
            return (
              <label key={id} className="flex items-start gap-2 rounded-md border border-border-subtle p-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={picked.includes(id)}
                  onChange={(e) =>
                    setPicked((p) => (e.target.checked ? [...p, id] : p.filter((x) => x !== id)))
                  }
                />
                <span className="text-body-s">
                  <span className="font-medium">{String(a.vendorName ?? a.vendorCode ?? 'Vendor')}</span> ·{' '}
                  {String(a.assignedQuantity)} {String(a.unitOfMeasure)} ·{' '}
                  {String(a.rateSourceType).replace(/([a-z])([A-Z])/g, '$1 $2')}
                </span>
              </label>
            );
          })
        )}
        {errors.assignments ? <StatusMessage kind="error" title={errors.assignments} /> : null}
      </fieldset>
      {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" busy={write.isPending}>
          Create draft PO
        </Button>
      </div>
    </form>
  );
}
