import { useId, useState, type ReactNode } from 'react';
import { isProblemDetailsError, isSodViolation, userMessageFor } from '@/shared/api/problem-details';
import { useSession } from '@/shared/auth/session';
import {
  contractFields,
  humanize,
  isOrphanReference,
  initialValues,
  toRequestBody,
  validate,
  type ContractField,
  type FormValues,
} from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { ComboboxField } from '@/shared/ui/Combobox';
import { FormFooter, formGridClass } from '@/shared/ui/DocumentForm';
import { MarkOptional, SelectField, TextareaField, TextField } from '@/shared/ui/Field';
import { FormErrorSummary, useDirty, useFormValidation } from '@/shared/ui/FormValidation';
import { StatusMessage } from '@/shared/ui/StatusMessage';
import { useToast } from '@/shared/ui/Toast';
import { formatDate, formatDateTime } from '@/shared/utils/format';
import {
  useCreateMaster,
  useLookup,
  useMasterLifecycle,
  useUpdateMaster,
  type MasterRow,
} from './master-api';
import { masterResource, type LookupSpec, type MasterResource } from './registry';

/** Shared pieces of the contract-driven master screens (FE-INT-02-A/B). */

export type Option = { value: string; label: string };
/**
 * One choice field. Lookups (customers, vendors, services, …) and lists longer than eight entries
 * are a type-ahead search box; short fixed lists stay a plain dropdown.
 */
export function PickField({
  label,
  required,
  error,
  hint,
  options,
  value,
  onChange,
  searchable,
  placeholder,
  name,
}: {
  placeholder?: string;
  /** Field name for validation (error summary links, blur checks). */
  name?: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  options: Option[];
  value: string;
  onChange: (v: string) => void;
  searchable?: boolean;
}) {
  if (searchable || options.length > 8)
    return (
      <ComboboxField
        label={label}
        name={name}
        required={required}
        error={error}
        hint={hint}
        placeholder={placeholder ?? 'Type to search…'}
        options={
          required || options.some((o) => o.value === '')
            ? options
            : [{ value: '', label: 'None' }, ...options]
        }
        value={value}
        onChange={onChange}
      />
    );
  return (
    <SelectField
      label={label}
      name={name}
      required={required}
      error={error}
      hint={hint}
      placeholder={placeholder ?? (required ? 'Choose…' : 'None')}
      options={options}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** Where a field's choices come from: master lookups, fixed server values, or record-local options. */
export type FieldSource = Pick<MasterResource, 'lookups' | 'choices'> & {
  options?: Record<string, Option[]>;
};
export function ErrorNote({ error }: { error: unknown }) {
  const id = isProblemDetailsError(error) ? error.correlationId : undefined;
  return (
    <StatusMessage
      kind="error"
      title={userMessageFor(error)}
      description={id ? `Reference for support: ${id}` : undefined}
    />
  );
}

/** A stale-stamp conflict (409), not a segregation-of-duties refusal that also uses 409. */
export const isConflict = (e: unknown) => isProblemDetailsError(e) && e.status === 409 && !isSodViolation(e);

export function ConflictNote() {
  return (
    <StatusMessage
      kind="error"
      title="This record was changed by someone else"
      description="The list has been reloaded. Close this dialog, open the latest version and apply your change again."
    />
  );
}

/** Read-only text for any server value: dates in the business format, lists joined, Yes/No. */
export function display(v: unknown): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T00:00(:00(\.0+)?)?(Z|[+-]00:00)?$/.test(v))
    return formatDate(v.slice(0, 10));
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDateTime(v);
  if (Array.isArray(v))
    return v.length ? v.map((x) => (x != null && typeof x === 'object' ? '…' : display(x))).join(', ') : '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** Lookup fields store a code or id; the label names the thing ("Category", not "Category code"). */
export const lookupLabel = (name: string) =>
  humanize(name).replace(/ (code|ISO code)$/i, '') || humanize(name);

/** Free-text fields that deserve a multi-line box spanning the form. */
const LONG_TEXT = /(description|notes|remarks|instructions|comments|narration|reason)$/i;

/** Text and choice fields first, tick boxes together at the end (easier to scan and fill). */
export function orderFields<F extends ContractField>(fields: F[]): F[] {
  return [...fields.filter((f) => f.kind !== 'boolean'), ...fields.filter((f) => f.kind === 'boolean')];
}

/**
 * Formerly the legend for the red asterisk. UX-008-A: required fields carry no asterisk and optional
 * ones say "(optional)", so there is nothing to explain. Kept for callers; renders nothing.
 */
export function RequiredNote(props: { fields: ContractField[] }) {
  void props;
  return null;
}

/** Shows a lookup id as its option label when the lookup is loaded. */
export function LookupCell({
  r,
  field,
  value,
}: {
  r: Pick<MasterResource, 'lookups'>;
  field: string;
  value: unknown;
}) {
  const spec = r.lookups?.[field];
  const { principal } = useSession();
  const lookupDef = spec ? masterResource(spec.resource) : undefined;
  const q = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && (!lookupDef || hasPermission(principal, lookupDef.view)),
  );
  if (value == null || value === '') return <>—</>;
  const hit = q.data?.options.find((o) => o.value === String(value));
  return <>{hit ? hit.label : display(value)}</>;
}

export function FieldInput({
  r,
  f,
  value,
  error,
  hint,
  onChange,
}: {
  r: FieldSource;
  f: ContractField;
  value: string | boolean;
  error?: string;
  hint?: string;
  onChange: (v: string | boolean) => void;
}) {
  const { principal } = useSession();
  const checkId = useId();
  const label = humanize(f.name);
  const spec = r.lookups?.[f.name];
  const lookupDef = spec ? masterResource(spec.resource) : undefined;
  const lookup = useLookup(
    spec?.resource,
    spec?.value ?? 'id',
    !!spec && (!lookupDef || hasPermission(principal, lookupDef.view)),
  );
  const choices = r.choices?.[f.name];
  const local = r.options?.[f.name];
  const lookupAllowed = !!spec && (!lookupDef || hasPermission(principal, lookupDef.view));
  if (f.kind === 'boolean') {
    return (
      <label htmlFor={checkId} className="flex items-center gap-2 self-end pb-2 text-body-s">
        <input
          id={checkId}
          type="checkbox"
          className="size-4"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        {label}
      </label>
    );
  }
  const str = typeof value === 'string' ? value : '';
  if (local) {
    return (
      <PickField
        name={f.name}
        label={label}
        required={f.mustFill}
        error={error}
        hint={hint}
        options={local}
        value={str}
        onChange={onChange}
      />
    );
  }
  if (choices) {
    return (
      <PickField
        name={f.name}
        label={label}
        required={f.mustFill}
        error={error}
        hint={hint}
        options={choices.map((c) => ({ value: c, label: humanize(c) }))}
        value={str}
        onChange={onChange}
      />
    );
  }
  if (spec && lookupAllowed && lookup.isLoading) {
    return (
      <ComboboxField
        name={f.name}
        label={lookupLabel(f.name)}
        required={f.mustFill}
        hint="Loading the list…"
        options={[]}
        value=""
        onChange={() => undefined}
        disabled
        placeholder="Loading…"
      />
    );
  }
  if (spec && lookup.data) {
    const opts = lookup.data.options
      .filter((o) => !o.inactive || o.value === str)
      .map((o) => ({ value: o.value, label: o.inactive ? `${o.label} (inactive)` : o.label }));
    if (str && !opts.some((o) => o.value === str))
      opts.push({ value: str, label: `${str} (current value, not in the list)` });
    return (
      <PickField
        name={f.name}
        searchable
        label={lookupLabel(f.name)}
        required={f.mustFill}
        error={error}
        options={opts}
        placeholder="Type a code or name to search…"
        hint={
          lookup.data.truncated
            ? 'Showing the first 100 records — type to search them.'
            : (hint ?? (opts.length === 0 ? 'No records yet — add them under Masters first.' : undefined))
        }
        value={str}
        onChange={onChange}
      />
    );
  }
  if (f.kind === 'json' || f.name.endsWith('Json')) {
    return (
      <TextareaField
        name={f.name}
        label={label}
        required={f.mustFill}
        error={error}
        hint={hint ?? 'Advanced: structured data in JSON format. Leave blank unless you were given a value.'}
        value={str}
        onChange={(e) => onChange(e.target.value)}
        className="sm:col-span-2"
      />
    );
  }
  if (f.kind === 'text' && LONG_TEXT.test(f.name) && !spec) {
    return (
      <TextareaField
        name={f.name}
        label={label}
        required={f.mustFill}
        error={error}
        hint={hint}
        rows={2}
        value={str}
        onChange={(e) => onChange(e.target.value)}
        className="sm:col-span-2"
      />
    );
  }
  const lower = f.name.toLowerCase();
  const type =
    f.kind === 'date'
      ? 'date'
      : f.kind === 'datetime'
        ? 'datetime-local'
        : lower.includes('email')
          ? 'email'
          : /(phone|mobile|whatsapp)/.test(lower)
            ? 'tel'
            : 'text';
  const fallbackHint = spec
    ? lookup.isError
      ? 'The list could not be loaded — type the code instead.'
      : !lookupAllowed
        ? `Your account cannot open the ${humanize(spec.resource.replace(/-/g, ' ')).toLowerCase()} list — type the ${f.kind === 'uuid' ? 'record reference' : 'code'}.`
        : undefined
    : f.kind === 'datetime'
      ? 'Your local time.'
      : undefined;
  return (
    <TextField
      name={f.name}
      label={label}
      required={f.mustFill}
      error={error}
      type={type}
      inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'integer' ? 'numeric' : undefined}
      hint={hint ?? fallbackHint}
      value={str}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function MasterForm({
  r,
  schema,
  row,
  onDone,
  onCreated,
}: {
  r: MasterResource;
  schema: string;
  row?: MasterRow;
  onDone: () => void;
  /** Called with the created record (e.g. to select a customer created from a picker). */
  onCreated?: (created: MasterRow | undefined) => void;
}) {
  const { principal } = useSession();
  const fields = contractFields(schema)
    .filter((f) => f.name !== 'concurrencyStamp')
    .map((f) => (r.mustFill?.includes(f.name) ? { ...f, mustFill: true } : f));
  const costHidden = r.costFields && !hasPermission(principal, r.costFields.permission);
  const visible = fields.filter(
    (f) =>
      !r.hidden?.includes(f.name) &&
      !(costHidden && r.costFields?.fields.includes(f.name)) &&
      !isOrphanReference(f, r.lookups),
  );
  const create = useCreateMaster(r);
  const update = useUpdateMaster(r);
  const m = row ? update : create;
  const toast = useToast();
  const [v, setV] = useState<FormValues>(() => initialValues(fields, row));
  // The contract checks as validation rules: shown as you go, in the summary, with server field errors.
  const val = useFormValidation(validate(visible, v), { serverError: m.error });
  const dirty = useDirty(v);
  const conflict = !!row && isConflict(update.error);
  return (
    <form
      noValidate
      className="space-y-4"
      {...val.formProps}
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        if (!val.validate()) return;
        const label = display(row?.[r.codeField] ?? v[r.codeField]);
        if (row) {
          const body = toRequestBody(fields, v, { concurrencyStamp: row.concurrencyStamp });
          update.mutate(
            { id: String(row.id), body },
            {
              onSuccess: () => {
                toast({ title: `${label} saved` });
                onDone();
              },
            },
          );
        } else {
          create.mutate(toRequestBody(fields, v), {
            onSuccess: (created) => {
              toast({ title: `${label} created` });
              onCreated?.(created);
              onDone();
            },
          });
        }
      }}
    >
      <FormErrorSummary {...val.summary} />
      <MarkOptional>
        <div className={formGridClass}>
          {orderFields(visible).map((f) => (
            <FieldInput
              key={f.name}
              r={r}
              f={f}
              value={v[f.name] ?? ''}
              hint={row ? r.keepWhenBlank?.[f.name]?.(row) : undefined}
              error={val.error(f.name)}
              onChange={(x) => setV((p) => ({ ...p, [f.name]: x }))}
            />
          ))}
        </div>
      </MarkOptional>
      {conflict ? <ConflictNote /> : m.error && !val.items.length ? <ErrorNote error={m.error} /> : null}
      <FormFooter
        sticky={false}
        dirty={dirty && !m.isSuccess}
        primary={{
          label: row ? 'Save changes' : 'Create',
          submit: true,
          busy: m.isPending,
          disabled: conflict,
        }}
        cancel={{ onClick: onDone }}
      />
    </form>
  );
}

export function LifecycleForm({
  r,
  row,
  action,
  onDone,
}: {
  r: MasterResource;
  row: MasterRow;
  action: 'activate' | 'deactivate';
  onDone: () => void;
}) {
  const m = useMasterLifecycle(r, action);
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const needReason = !!r.reasonRequired && action === 'deactivate';
  const conflict = isConflict(m.error);
  const verb = action === 'activate' ? 'Activate' : 'Deactivate';
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.isPending) return;
        if (needReason && !reason.trim()) return setMissing(true);
        m.mutate(
          {
            id: String(row.id),
            concurrencyStamp: String(row.concurrencyStamp),
            reason: reason.trim() || null,
          },
          {
            onSuccess: () => {
              toast({ title: `${display(row[r.codeField])} ${action}d` });
              onDone();
            },
          },
        );
      }}
    >
      <TextField
        label={needReason ? 'Reason' : 'Reason (optional)'}
        required={needReason}
        value={reason}
        onChange={(e) => {
          setMissing(false);
          setReason(e.target.value);
        }}
        error={missing ? 'Give the reason.' : undefined}
      />
      {conflict ? <ConflictNote /> : m.error ? <ErrorNote error={m.error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" busy={m.isPending} disabled={conflict}>
          {verb}
        </Button>
      </div>
    </form>
  );
}

/** Small contract-driven form used for child records. */
export function ContractForm({
  schema,
  include,
  exclude = [],
  extra,
  required = [],
  options,
  lookups,
  choices,
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  schema: string;
  /** Only these fields are shown (others are sent as null/false unless in `extra`). */
  include?: string[];
  exclude?: string[];
  /** Fixed values merged into the request body (e.g. concurrency stamp). */
  extra?: Record<string, unknown>;
  /** Fields the server requires although the contract marks them nullable. */
  required?: string[];
  options?: Record<string, Option[]>;
  lookups?: Record<string, LookupSpec>;
  choices?: Record<string, readonly string[]>;
  initial?: Record<string, unknown>;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (body: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const all = contractFields(schema).filter((f) => f.name !== 'concurrencyStamp');
  const fields = all
    .filter(
      (f) =>
        !exclude.includes(f.name) &&
        (!include || include.includes(f.name)) &&
        !(extra && f.name in extra) &&
        (include?.includes(f.name) || !isOrphanReference(f, lookups)),
    )
    .map((f) => (required.includes(f.name) ? { ...f, mustFill: true } : f));
  const [v, setV] = useState<FormValues>(() => initialValues(all, initial));
  const val = useFormValidation(validate(fields, v), { serverError: error });
  const dirty = useDirty(v);
  return (
    <form
      noValidate
      className="space-y-4 rounded-xl border border-border-subtle p-4"
      {...val.formProps}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        if (!val.validate()) return;
        onSubmit(toRequestBody(all, v, extra));
      }}
    >
      <FormErrorSummary {...val.summary} />
      <MarkOptional>
        <div className={formGridClass}>
          {orderFields(fields).map((f) => (
            <FieldInput
              key={f.name}
              r={{ lookups, choices, options }}
              f={f}
              value={v[f.name] ?? ''}
              error={val.error(f.name)}
              onChange={(x) => setV((p) => ({ ...p, [f.name]: x }))}
            />
          ))}
        </div>
      </MarkOptional>
      {isConflict(error) ? <ConflictNote /> : error && !val.items.length ? <ErrorNote error={error} /> : null}
      <FormFooter
        sticky={false}
        // A sub-form on a record page: its keys would clash with the page, so no shortcuts here.
        keyboard={false}
        dirty={dirty}
        primary={{ label: submitLabel, submit: true, busy: pending }}
        cancel={{ onClick: onCancel }}
      />
    </form>
  );
}
