import { Plus, Trash2 } from 'lucide-react';
import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { Button } from '@/shared/ui/Button';
import { Combobox, type ComboOption } from '@/shared/ui/Combobox';
import { inputClasses } from '@/shared/ui/Field';
import { PickField } from '@/features/master-data/master-ui';
import { useLookup } from '@/features/master-data/master-api';
import { masterResource, type LookupSpec } from '@/features/master-data/registry';

/**
 * Editable lines for documents that carry line arrays (product lists, GRNs, outbound requests,
 * counts, transfers, …). Each column is a plain input or a searchable picker; values are kept
 * as strings and converted by `toLines` when the request is built.
 */
export type GridValue = Record<string, string>;

export interface GridCol {
  key: string;
  label: string;
  kind?: 'text' | 'number' | 'date' | 'pick';
  options?: ComboOption[];
  required?: boolean;
  /** Read-only cell (e.g. the SKU of a line being verified). */
  readOnly?: boolean;
  width?: string;
  hint?: string;
}

export function LineGrid({
  caption,
  cols,
  rows,
  onChange,
  blank,
  errors,
  fixed = false,
}: {
  caption: string;
  cols: GridCol[];
  rows: GridValue[];
  onChange: (rows: GridValue[]) => void;
  /** A new empty line; omit with `fixed` when lines come from the record. */
  blank?: GridValue;
  errors?: Record<number, string>;
  /** Lines are given by the record: no add or remove. */
  fixed?: boolean;
}) {
  const set = (i: number, key: string, v: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border-subtle">
        <table className="w-full min-w-[640px] text-body-s">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-muted text-left text-caption uppercase tracking-wide text-fg-muted">
            <tr>
              <th scope="col" className="w-10 px-2 py-2">
                #
              </th>
              {cols.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`px-2 py-2 font-medium ${c.kind === 'number' ? 'text-right' : ''}`}
                  style={{ width: c.width }}
                >
                  {c.label}
                  {c.required && !c.readOnly ? (
                    <span aria-hidden="true" className="text-brand">
                      {' '}
                      *
                    </span>
                  ) : null}
                </th>
              ))}
              {fixed ? null : (
                <th scope="col" className="w-10 px-2 py-2">
                  <span className="sr-only">Remove</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={i}
                className={`border-t border-border-subtle align-top ${errors?.[i] ? 'bg-danger-subtle/40' : ''}`}
              >
                <td className="px-2 py-2 text-fg-muted tabular-nums">{i + 1}</td>
                {cols.map((c) => {
                  const name = `${c.label} line ${i + 1}`;
                  const v = r[c.key] ?? '';
                  return (
                    <td key={c.key} className="px-2 py-1.5">
                      {c.readOnly ? (
                        <span
                          className={`block pt-2 ${c.kind === 'number' ? 'text-right tabular-nums' : ''}`}
                        >
                          {v || '—'}
                        </span>
                      ) : c.kind === 'pick' ? (
                        <Combobox
                          ariaLabel={name}
                          options={c.options ?? []}
                          value={v}
                          onChange={(nv) => set(i, c.key, nv)}
                        />
                      ) : (
                        <input
                          aria-label={name}
                          aria-invalid={errors?.[i] ? true : undefined}
                          className={`${inputClasses} h-9 ${c.kind === 'number' ? 'text-right tabular-nums' : ''}`}
                          placeholder={c.hint}
                          type={c.kind === 'date' ? 'date' : 'text'}
                          inputMode={c.kind === 'number' ? 'decimal' : undefined}
                          value={v}
                          onChange={(e) => set(i, c.key, e.target.value)}
                        />
                      )}
                    </td>
                  );
                })}
                {fixed ? null : (
                  <td className="px-2 py-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove line ${i + 1}`}
                      disabled={rows.length <= 1}
                      onClick={() => onChange(rows.filter((_, j) => j !== i))}
                      icon={<Trash2 aria-hidden="true" />}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {errors && Object.keys(errors).length ? (
        <div role="alert">
          <ul className="space-y-1 text-body-s text-danger">
            {Object.entries(errors).map(([i, m]) => (
              <li key={i}>
                Line {Number(i) + 1}: {m}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fixed || !blank ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus aria-hidden="true" />}
            onClick={() => onChange([...rows, { ...blank }])}
          >
            Add line
          </Button>
          <span className="text-caption text-fg-muted">
            {rows.length} {rows.length === 1 ? 'line' : 'lines'}
            {cols.some((c) => c.required && !c.readOnly) ? ' · columns marked * are required' : ''}
          </span>
        </div>
      )}
    </div>
  );
}

/** Line checks shared by every grid: required cells, numbers, positive quantities. */
export function checkLines(
  rows: GridValue[],
  cols: GridCol[],
  positive: string[] = [],
): Record<number, string> {
  const out: Record<number, string> = {};
  rows.forEach((r, i) => {
    for (const c of cols) {
      const v = (r[c.key] ?? '').trim();
      if (c.required && !c.readOnly && !v) {
        out[i] = `${c.label} is required.`;
        return;
      }
      if (v && c.kind === 'number' && !Number.isFinite(Number(v))) {
        out[i] = `${c.label} must be a number.`;
        return;
      }
      if (v && positive.includes(c.key) && Number(v) <= 0) {
        out[i] = `${c.label} must be more than zero.`;
        return;
      }
    }
  });
  return out;
}

/** Grid strings → request values: numbers for number columns, null for blanks. */
export function lineValue(c: GridCol | undefined, v: string | undefined): unknown {
  const t = (v ?? '').trim();
  if (!t) return null;
  if (c?.kind === 'number') return Number(t);
  return t;
}

export function toLines(rows: GridValue[], cols: GridCol[], keep: string[] = []) {
  return rows.map((r) => {
    const o: Record<string, unknown> = {};
    for (const c of cols) if (!c.readOnly) o[c.key] = lineValue(c, r[c.key]);
    for (const k of keep) o[k] = r[k] ?? null;
    return o;
  });
}

/** A searchable master picker (warehouse, customer, vendor, …) for hand-built forms and filters. */
export function LookupPick({
  label,
  spec,
  value,
  onChange,
  required,
  hint,
  allLabel,
}: {
  label: string;
  spec: LookupSpec;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  hint?: string;
  /** Shown as the empty choice in filters (e.g. "All warehouses"). */
  allLabel?: string;
}) {
  const { principal } = useSession();
  const def = masterResource(spec.resource);
  const allowed = !def || hasPermission(principal, def.view);
  const q = useLookup(spec.resource, spec.value ?? 'id', allowed);
  const options = (q.data?.options ?? [])
    .filter((o) => !o.inactive || o.value === value)
    .map((o) => ({ value: o.value, label: o.label }));
  return (
    <PickField
      searchable
      label={label}
      required={required && !allLabel}
      hint={!allowed || q.isError ? 'List unavailable for your account.' : hint}
      placeholder={q.isPending && allowed ? 'Loading…' : (allLabel ?? 'Type to search…')}
      options={allLabel ? [{ value: '', label: allLabel }, ...options] : options}
      value={value}
      onChange={onChange}
    />
  );
}

/** Option label lookup for showing ids as names in tables. */
export function useNames(spec: LookupSpec): Record<string, string> {
  const { principal } = useSession();
  const def = masterResource(spec.resource);
  const q = useLookup(spec.resource, spec.value ?? 'id', !def || hasPermission(principal, def.view));
  return Object.fromEntries((q.data?.options ?? []).map((o) => [o.value, o.label]));
}
