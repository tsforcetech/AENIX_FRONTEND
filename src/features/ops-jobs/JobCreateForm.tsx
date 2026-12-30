import { Plus } from 'lucide-react';
import { useState } from 'react';
import { contractFields, initialValues, toRequestBody, type FormValues } from '@/shared/contract/schema';
import { Button } from '@/shared/ui/Button';
import { FormFooter, FormGrid } from '@/shared/ui/DocumentForm';
import { MarkOptional } from '@/shared/ui/Field';
import { FormErrorSummary, useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { useToast } from '@/shared/ui/Toast';
import { AutoNumberField } from '@/shared/ui/AutoNumberField';
import { mutateNumbered, newNumberPin } from '@/features/ops-shared/ops-ui';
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

/** Line checks as validation rules: `lines.<i>.<field>` → "Line 2: choose a service". */
export function lineRulesOf(errs: Record<string, string>[]): Record<string, string> {
  const out: Record<string, string> = {};
  errs.forEach((e, i) => {
    for (const [k, m] of Object.entries(e))
      out[`lines.${i}.${k}`] = `Line ${i + 1}: ${m.charAt(0).toLowerCase()}${m.slice(1)}`;
  });
  return out;
}

/** The messages for one line card's fields, from the form's validation. */
export function lineErrorsOf(
  i: number,
  keys: string[],
  error: (name: string) => string | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) {
    const m = error(`lines.${i}.${k}`);
    if (m) out[k] = m;
  }
  return out;
}

export function JobCreateForm({ onDone }: { onDone: (id?: string) => void }) {
  const toast = useToast();
  const write = useJobWrite();
  const all = contractFields(SCHEMA);
  const fields = all.filter((f) => SHOWN.includes(f.name));
  const [idem] = useState(newIdempotencyKey);
  // The direct-create fingerprint includes the job number: a resubmit keeps the number with the key.
  const [pin] = useState(newNumberPin);
  const [v, setV] = useState<FormValues>(() => ({
    ...initialValues(all),
    jobDate: todayValue('date'),
    currency: 'AED',
  }));
  const [lines, setLines] = useState<FormValues[]>(() => [emptyLine()]);
  // The form's checks (unchanged) as validation rules: shown as you go and in the error summary.
  const header = opsValidate(fields, v);
  if (!v.customerId) header.customerId = 'Choose a customer';
  if (String(v.currency ?? '').trim().length !== 3) header.currency = 'Enter a 3-letter currency code';
  const lineErrs = lines.map(validateLine);
  const val = useFormValidation(
    {
      ...header,
      lines: !lines.length && 'Add at least one service line.',
      ...lineRulesOf(lineErrs),
    },
    { serverError: write.error },
  );
  const dirty = useDirty({ v, lines });
  return (
    <form
      noValidate
      className="doc-form space-y-5"
      {...val.formProps}
      onSubmit={(e) => {
        e.preventDefault();
        if (write.isPending) return;
        if (!val.validate()) return;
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
          pin,
        );
      }}
    >
      <FormErrorSummary {...val.summary} />
      <MarkOptional>
        <FormGrid>
          <AutoNumberField label="Job number" />
          {fields.map((f) => (
            <OpsFieldInput
              key={f.name}
              r={{ lookups: JOB_LOOKUPS }}
              f={f}
              value={v[f.name] ?? ''}
              error={val.error(f.name)}
              onChange={(x) => setV((p) => ({ ...p, [f.name]: x }))}
            />
          ))}
        </FormGrid>
        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold">Service lines</legend>
          {lines.map((line, i) => (
            <div
              key={i}
              data-field-scope={`lines.${i}`}
              className="space-y-3 rounded-xl border border-border-subtle p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-semibold text-fg-muted">Line {i + 1}</p>
                {lines.length > 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove line ${i + 1}`}
                    onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              <JobLineFields
                value={line}
                errors={lineErrorsOf(i, Object.keys(lineErrs[i] ?? {}), val.error)}
                onChange={(nv) => setLines((all) => all.map((x, j) => (j === i ? nv : x)))}
              />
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
      </MarkOptional>
      {isConflict(write.error) ? (
        <ConflictNote />
      ) : write.error && !val.items.length ? (
        <ErrorNote error={write.error} />
      ) : null}
      <FormFooter
        sticky={false}
        dirty={dirty && !write.isSuccess}
        saveDraft={{ label: 'Create draft job', submit: true, busy: write.isPending }}
        cancel={{ onClick: () => onDone() }}
      />
    </form>
  );
}
