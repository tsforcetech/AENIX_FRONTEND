import { Plus } from 'lucide-react';
import { useState } from 'react';
import { contractFields, initialValues, toRequestBody, type FormValues } from '@/shared/contract/schema';
import { Button } from '@/shared/ui/Button';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { mutateNumbered } from '@/features/ops-shared/ops-ui';
import { ConflictNote, ErrorNote, isConflict } from '@/features/master-data/master-ui';
import { OpsFieldInput, opsValidate, todayValue } from '@/features/ops-shared/fields';
import type { LookupSpec } from '@/features/master-data/registry';
import { emptyLine, JobLineFields, lineBody, validateLine } from './JobLineFields';
import { JOBS, newIdempotencyKey, useJobWrite } from './jobs-api';

/**
 * OP007.02 Direct job creation — POST /api/v1/operations/jobs (CreateDirectJobRequest).
 * Server rules (JobService.cs L220–L235): job number required, at least one service line,
 * 3-letter currency; each line's price is validated against its rate source.
 */
const SCHEMA = 'CreateDirectJobRequest';
const SHOWN = [
  'jobDate',
  'customerId',
  'customerReference',
  'currency',
  'divisionId',
  'priority',
  'executionMethodCode',
  'plannedStartUtc',
  'plannedCompletionUtc',
  'remarks',
];
export const JOB_LOOKUPS: Record<string, LookupSpec> = {
  customerId: { resource: 'customers', value: 'id' },
  currency: { resource: 'currencies', value: 'isoCode' },
  divisionId: { resource: 'divisions', value: 'id' },
  executionMethodCode: { resource: 'execution-methods', value: 'code' },
};

export function JobCreateForm({ onDone }: { onDone: (id?: string) => void }) {
  const toast = useToast();
  const write = useJobWrite();
  const all = contractFields(SCHEMA);
  const fields = all.filter((f) => SHOWN.includes(f.name));
  const [idem] = useState(newIdempotencyKey);
  const [v, setV] = useState<FormValues>(() => ({
    ...initialValues(all),
    jobDate: todayValue('date'),
    currency: 'AED',
  }));
  const [lines, setLines] = useState<FormValues[]>(() => [emptyLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, string>[]>([]);
  const [formError, setFormError] = useState<string>();
  return (
    <form
      noValidate
      className="doc-form space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        const errs = opsValidate(fields, v);
        if (!v.customerId) errs.customerId = 'Choose a customer';
        if (String(v.currency ?? '').trim().length !== 3) errs.currency = 'Enter a 3-letter currency code';
        const lerrs = lines.map(validateLine);
        const fe = lines.length ? undefined : 'Add at least one service line.';
        setErrors(errs);
        setLineErrors(lerrs);
        setFormError(fe);
        if (fe || Object.keys(errs).length || lerrs.some((x) => Object.keys(x).length)) return;
        const body = toRequestBody(all, v, {
          assignedEmployeeIds: null,
          idempotencyKey: idem,
          services: lines.map(lineBody),
        });
        mutateNumbered(
          write,
          'JOB',
          (n) => ({ method: 'post', path: JOBS, body: { ...body, jobNumber: n } }),
          {
            onSuccess: (created, n) => {
              toast({ title: `Job ${n} created as draft` });
              onDone(typeof created?.id === 'string' ? created.id : undefined);
            },
          },
        );
      }}
    >
      <div className="max-w-2xl space-y-3.5">
        <AutoNumberField label="Job number" />
        {fields.map((f) => (
          <OpsFieldInput
            key={f.name}
            r={{ lookups: JOB_LOOKUPS }}
            f={f}
            value={v[f.name] ?? ''}
            error={errors[f.name]}
            onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
          />
        ))}
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Service lines</legend>
        {lines.map((line, i) => (
          <div key={i} className="space-y-3 rounded-md border border-border-subtle p-3">
            <p className="text-caption font-semibold text-fg-muted">Line {i + 1}</p>
            <JobLineFields
              value={line}
              errors={lineErrors[i] ?? {}}
              onChange={(nv) => setLines((all) => all.map((x, j) => (j === i ? nv : x)))}
            />
            {lines.length > 1 ? (
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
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
          onClick={() => setLines((all) => [...all, emptyLine()])}
        >
          Add service line
        </Button>
      </fieldset>
      {formError ? <StatusMessage kind="error" title={formError} /> : null}
      {isConflict(write.error) ? <ConflictNote /> : write.error ? <ErrorNote error={write.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" busy={write.isPending}>
          Create draft job
        </Button>
      </div>
    </form>
  );
}
