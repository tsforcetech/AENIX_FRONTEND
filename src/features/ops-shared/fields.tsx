import { useId, useState, type ReactNode } from 'react';
import { useSession } from '@/shared/auth/session';
import {
  contractFields,
  humanize,
  isOrphanReference,
  initialValues,
  toRequestBody,
  validate,
  type ContractField,
  type FieldKind,
  type FormValues,
} from '@/shared/contract/schema';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { TextareaField, TextField } from '@/shared/ui/Field';
import {
  ConflictNote,
  ErrorNote,
  isConflict,
  PickField,
  type Option,
} from '@/features/master-data/master-ui';
import { useLookup } from '@/features/master-data/master-api';
import { masterResource, type LookupSpec } from '@/features/master-data/registry';

/**
 * Operations form kit: plain-language labels for contract field names, a field renderer that
 * never asks for a raw id, and the form used by every ActionDialog.
 */

/** "…code" is dropped after these words: "currencyCode" → "Currency", "uomCode" → "Unit". */
const DROP_CODE_AFTER = new Set(['currency', 'country', 'uom', 'unit', 'method', 'condition', 'frequency']);
const WORDS: Record<string, string> = {
  ref: 'reference',
  refs: 'references',
  uom: 'unit',
  kg: '(kg)',
  cbm: '(CBM)',
  timestamp: 'time',
  hs: 'HS',
  qty: 'quantity',
};

/**
 * A field name as staff would say it. Builds on the contract humaniser and removes wire jargon:
 *   plannedDepartureUtc → "Planned departure" (date/time inputs are local time; converted on save)
 *   cutoffHourUtc       → "Cutoff hour (UTC)" (a plain number that really is UTC)
 *   currencyCode        → "Currency" · cargoUom → "Cargo unit" · customerPoRef → "Customer PO reference"
 *   verifiedDocumentIds → "Verified documents" · handlingRestrictionsJson → "Handling restrictions"
 *   eventTimestampUtc   → "Event time" · cargoWeightKg → "Cargo weight (kg)"
 */
export function fieldLabel(name: string, kind?: FieldKind): string {
  let n = name.replace(/Json$/, '');
  let suffix = '';
  if (/Ids$/.test(n)) n = `${n.slice(0, -3)}s`;
  if (/Utc$/.test(n)) {
    n = n.slice(0, -3);
    if (kind && kind !== 'date' && kind !== 'datetime') suffix = ' (UTC)';
  }
  const words = humanize(n).split(' ');
  const out: string[] = [];
  words.forEach((w, i) => {
    const low = w.toLowerCase();
    if (low === 'code' && i > 0 && DROP_CODE_AFTER.has(words[i - 1]!.toLowerCase())) return;
    out.push(WORDS[low] ?? w);
  });
  const s = out.join(' ') + suffix;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Planned departure" → "planned departure", but "VAT code" stays "VAT code". */
const lowerFirst = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const isLongText = (name: string) =>
  /^(remarks|notes|reason|description)$|(Reason|Remarks|Notes)$/.test(name);

/** Required dates that are almost always "today" (expense date, event time, …) — not plans, periods or
 * accounting/posting dates (those are a finance decision, so they stay empty). */
const isTodayField = (f: ContractField) =>
  (f.kind === 'date' || f.kind === 'datetime') &&
  /(Date|Timestamp)(Utc)?$|^date$/.test(f.name) &&
  !/^(start|end|expiry|expected|valid|due|planned|scheduled|next|from|to|effective|revised|period|original|accounting|posting)/i.test(
    f.name,
  );

const isCurrencyField = (f: ContractField) => /^(currency|currencyCode)$/.test(f.name);

/** Today / now as the value a date or datetime-local input expects (local time). */
export function todayValue(kind: FieldKind): string {
  const n = new Date();
  const local = new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString();
  return kind === 'date' ? local.slice(0, 10) : local.slice(0, 16);
}

/** Sensible starting values for empty required fields: today's date, AED. Never overrides a value. */
export function withDefaults(fields: ContractField[], v: FormValues): FormValues {
  const out = { ...v };
  for (const f of fields) {
    if (!f.mustFill || (typeof out[f.name] === 'string' && out[f.name] !== '')) continue;
    if (isTodayField(f)) out[f.name] = todayValue(f.kind);
    else if (isCurrencyField(f)) out[f.name] = 'AED';
  }
  return out;
}

/** Contract checks with messages that use the field's plain label ("Choose a vehicle", "Enter …"). */
export function opsValidate(
  fields: ContractField[],
  v: FormValues,
  opts: { labels?: Record<string, string>; picks?: string[] } = {},
): Record<string, string> {
  const errs = validate(fields, v);
  for (const f of fields) {
    if (!errs[f.name]?.startsWith('Enter ') || errs[f.name] === 'Enter a number') continue;
    if (errs[f.name] === 'Enter a whole number' || errs[f.name] === 'Enter valid JSON') continue;
    const label = lowerFirst(opts.labels?.[f.name] ?? fieldLabel(f.name, f.kind));
    errs[f.name] = opts.picks?.includes(f.name)
      ? `Choose ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`
      : `Enter ${label}`;
  }
  return errs;
}

export interface OpsFieldSource {
  lookups?: Record<string, LookupSpec>;
  choices?: Record<string, readonly string[]>;
  options?: Record<string, Option[]>;
}

/**
 * One contract field. Same behaviour as the master-data FieldInput, plus: plain labels, a label
 * or hint override, long text as a text area, and lookups that stay a search box while loading
 * (an id is never typed by hand).
 */
export function OpsFieldInput({
  r,
  f,
  value,
  error,
  hint,
  label: labelOverride,
  onChange,
}: {
  r: OpsFieldSource;
  f: ContractField;
  value: string | boolean;
  error?: string;
  hint?: ReactNode;
  label?: string;
  onChange: (v: string | boolean) => void;
}) {
  const { principal } = useSession();
  const checkId = useId();
  const label = labelOverride ?? fieldLabel(f.name, f.kind);
  const spec = r.lookups?.[f.name];
  const lookupDef = spec ? masterResource(spec.resource) : undefined;
  const allowed = !!spec && (!lookupDef || hasPermission(principal, lookupDef.view));
  const lookup = useLookup(spec?.resource, spec?.value ?? 'id', allowed);
  const choices = r.choices?.[f.name];
  const local = r.options?.[f.name];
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
  const pick = (
    options: Option[],
    extra?: { searchable?: boolean; hint?: ReactNode; placeholder?: string },
  ) => (
    <PickField
      name={f.name}
      label={label}
      required={f.mustFill}
      error={error}
      hint={extra?.hint ?? hint}
      options={options}
      value={str}
      onChange={onChange}
      searchable={extra?.searchable}
      placeholder={extra?.placeholder}
    />
  );
  if (local) return pick(local);
  if (choices) return pick(choices.map((c) => ({ value: c, label: humanize(c) })));
  const byId = !spec?.value || /id$/i.test(spec.value);
  if (spec && lookup.data) {
    const opts = lookup.data.options
      .filter((o) => !o.inactive || o.value === str)
      .map((o) => ({ value: o.value, label: o.inactive ? `${o.label} (inactive)` : o.label }));
    if (str && !opts.some((o) => o.value === str))
      opts.push({ value: str, label: 'Current value (not in list)' });
    return pick(opts, {
      searchable: true,
      hint: lookup.data.truncated ? 'Showing the first 100 records — type to search them.' : undefined,
    });
  }
  // Still loading, or an id-valued list the account cannot read: keep a search box, never a raw id input.
  if (spec && allowed && lookup.isPending)
    return pick(str ? [{ value: str, label: 'Current value' }] : [], {
      searchable: true,
      placeholder: 'Loading…',
    });
  if (spec && byId)
    return pick(str ? [{ value: str, label: 'Current value' }] : [], {
      searchable: true,
      hint: 'List unavailable for your account — ask an administrator for access.',
    });
  if (f.kind === 'json') {
    return (
      <TextareaField
        name={f.name}
        label={label}
        required={f.mustFill}
        error={error}
        hint={hint ?? 'Structured data (JSON).'}
        value={str}
        onChange={(e) => onChange(e.target.value)}
        className="sm:col-span-2"
      />
    );
  }
  if (f.kind === 'text' && isLongText(f.name)) {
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
  const type =
    f.kind === 'date'
      ? 'date'
      : f.kind === 'datetime'
        ? 'datetime-local'
        : f.name.toLowerCase().includes('email')
          ? 'email'
          : 'text';
  return (
    <TextField
      name={f.name}
      label={label}
      required={f.mustFill}
      error={error}
      type={type}
      inputMode={f.kind === 'number' ? 'decimal' : f.kind === 'integer' ? 'numeric' : undefined}
      hint={spec && (lookup.isError || !allowed) ? 'List unavailable — type the code.' : hint}
      value={str}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export interface OpsFormProps extends OpsFieldSource {
  schema: string;
  /** Only these fields are shown (others are sent as null/false unless in `extra`). */
  include?: string[];
  exclude?: string[];
  /** Fixed values merged into the request body (e.g. concurrency stamp). */
  extra?: Record<string, unknown>;
  /** Fields the server requires although the contract marks them nullable. */
  required?: string[];
  initial?: Record<string, unknown>;
  /** Plain labels for fields whose generated label is not clear enough. */
  labels?: Record<string, string>;
  /** Help text under a field. */
  hints?: Record<string, ReactNode>;
  submitLabel: string;
  /** "danger" for irreversible actions (cancel, reject, void): the submit button is red. */
  tone?: 'danger';
  pending: boolean;
  error: unknown;
  onSubmit: (body: Record<string, unknown>) => void;
  onCancel: () => void;
  /** Wording of the dismiss button (default "Cancel"; "Keep job" style for destructive actions). */
  cancelLabel?: string;
}

/**
 * Contract-driven form (drop-in for the master-data ContractForm) with operations defaults: plain
 * labels and messages, today's date and AED prefilled for empty required fields, pickers instead of
 * ids, required fields first.
 */
export function OpsForm({
  schema,
  include,
  exclude = [],
  extra,
  required = [],
  options,
  lookups,
  choices,
  initial,
  labels,
  hints,
  submitLabel,
  tone,
  pending,
  error,
  onSubmit,
  onCancel,
  cancelLabel = 'Cancel',
}: OpsFormProps) {
  const all = contractFields(schema).filter((f) => f.name !== 'concurrencyStamp');
  const shown = all
    .filter(
      (f) =>
        !exclude.includes(f.name) &&
        (!include || include.includes(f.name)) &&
        !(extra && f.name in extra) &&
        (include?.includes(f.name) || !isOrphanReference(f, lookups)),
    )
    .map((f) => (required.includes(f.name) ? { ...f, mustFill: true } : f));
  // Keep the caller's order when it lists fields; otherwise contract order.
  const fields = include
    ? [...shown].sort((a, b) => include.indexOf(a.name) - include.indexOf(b.name))
    : shown;
  const [v, setV] = useState<FormValues>(() => withDefaults(fields, initialValues(all, initial)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const picks = fields
    .filter((f) => lookups?.[f.name] || choices?.[f.name] || options?.[f.name])
    .map((f) => f.name);
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const errs = opsValidate(fields, v, { labels, picks });
        setErrors(errs);
        if (Object.keys(errs).length) return;
        onSubmit(toRequestBody(all, v, extra));
      }}
    >
      {fields.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => (
            <OpsFieldInput
              key={f.name}
              r={{ lookups, choices, options }}
              f={f}
              label={labels?.[f.name]}
              hint={hints?.[f.name]}
              value={v[f.name] ?? ''}
              error={errors[f.name]}
              onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))}
            />
          ))}
        </div>
      ) : null}
      {fields.some((f) => f.mustFill) ? (
        <p className="text-caption text-fg-muted">
          Fields marked <span className="text-brand">*</span> are required.
        </p>
      ) : null}
      {isConflict(error) ? <ConflictNote /> : error ? <ErrorNote error={error} /> : null}
      <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
        <Button type="button" variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="submit" variant={tone === 'danger' ? 'danger' : 'primary'} busy={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
