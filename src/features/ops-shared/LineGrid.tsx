import { useSession } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import { ItemTable } from '@/shared/ui/ItemTable';
import { Combobox, type ComboOption } from '@/shared/ui/Combobox';
import { inputClasses } from '@/shared/ui/Field';
import { pasteIntoRows, type PasteField } from '@/shared/ui/grid-paste';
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
  /** Narrowest the column may get (e.g. "9rem"): on narrow screens the grid scrolls instead. */
  minWidth?: string;
  hint?: string;
  /**
   * A money cell that also takes a percentage: typing "10%" becomes 10% of this base when the cell is
   * left (e.g. a line discount of quantity × rate). Only the amount is sent.
   */
  percentOf?: (row: GridValue) => number;
  /** A pick that fills other cells of its line (e.g. a service fills its default rate; still editable). */
  onPick?: (value: string, row: GridValue) => Partial<GridValue>;
}

/** "10%" of `base` as a 2-dp amount string; anything else unchanged. */
export function percentToAmount(v: string, base: number): string {
  const m = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(v);
  if (!m || !Number.isFinite(base)) return v;
  return (Math.round(base * Number(m[1])) / 100).toFixed(2);
}

export function LineGrid({
  caption,
  cols,
  rows,
  onChange,
  blank,
  errors,
  fixed = false,
  addLabel = 'Add line',
  amount,
  listErrors = true,
  fieldScope,
  minWidth = 640,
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
  /** The add button's text (document editors use "Add new row"). */
  addLabel?: string;
  /** A read-only Amount column worked out from the row (e.g. quantity × rate − discount). */
  amount?: (row: GridValue) => string;
  /** List line problems under the grid (off where the form's error summary lists them). */
  listErrors?: boolean;
  /** Validation scope of the lines (`<scope>.<i>`); default `lines`. Give each grid of a form its own. */
  fieldScope?: string;
  /** The table's narrowest width in px; below it the grid scrolls sideways inside its card. */
  minWidth?: number;
}) {
  const set = (i: number, key: string, v: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  const editable = cols.filter((c) => !c.readOnly);
  // Spreadsheet paste (UX-008-A): the editable columns in screen order.
  const pasteFields: PasteField<GridValue>[] = editable.map((c) => ({
    key: c.key,
    kind: c.kind ?? 'text',
    options: c.options,
    set: (r, v) => ({ ...r, [c.key]: v }),
  }));
  const isEmpty = (r: GridValue) =>
    editable.every((c) => (r[c.key] ?? '').trim() === '' || (blank && r[c.key] === blank[c.key]));
  // Rows have no id of their own; their position is their key (as before).
  return (
    <div className="space-y-2">
      <ItemTable<GridValue>
        caption={caption}
        rows={rows}
        rowKey={(_, i) => i}
        minWidth={minWidth}
        fieldScope={fieldScope}
        invalid={(i) => !!errors?.[i]}
        columns={[
          ...cols.map((c) => ({
            key: c.key,
            header: c.label,
            width: c.width,
            minWidth: c.minWidth,
            required: c.required && !c.readOnly,
            align: c.kind === 'number' ? ('right' as const) : undefined,
          })),
          ...(amount ? [{ key: '__amount', header: 'Amount', align: 'right' as const, width: '7rem' }] : []),
        ]}
        cell={(r, col, i) => {
          if (col.key === '__amount')
            return <span className="block pt-2 font-medium tabular-nums">{amount?.(r)}</span>;
          const c = cols.find((x) => x.key === col.key)!;
          const name = `${c.label} line ${i + 1}`;
          const v = r[c.key] ?? '';
          return c.readOnly ? (
            <span className={`block pt-2 ${c.kind === 'number' ? 'text-right tabular-nums' : ''}`}>
              {v || '—'}
            </span>
          ) : c.kind === 'pick' ? (
            <div className="text-left" data-field-name={c.key} data-paste-field={c.key}>
              <Combobox
                ariaLabel={name}
                placeholder={c.hint ?? 'Search…'}
                options={c.options ?? []}
                value={v}
                onChange={(nv) =>
                  c.onPick
                    ? onChange(
                        rows.map((x, j) =>
                          j === i ? ({ ...x, ...c.onPick!(nv, x), [c.key]: nv } as GridValue) : x,
                        ),
                      )
                    : set(i, c.key, nv)
                }
              />
            </div>
          ) : (
            <input
              data-field-name={c.key}
              data-paste-field={c.key}
              aria-label={name}
              aria-invalid={errors?.[i] ? true : undefined}
              className={`${inputClasses} h-9 ${c.kind === 'number' ? 'text-right tabular-nums' : ''}`}
              placeholder={c.hint}
              type={c.kind === 'date' ? 'date' : 'text'}
              inputMode={c.kind === 'number' ? 'decimal' : undefined}
              value={v}
              onChange={(e) => set(i, c.key, e.target.value)}
              onBlur={
                c.percentOf
                  ? (e) => {
                      const to = percentToAmount(e.target.value, c.percentOf!(r));
                      if (to !== e.target.value) set(i, c.key, to);
                    }
                  : undefined
              }
            />
          );
        }}
        onRemove={fixed ? undefined : (i) => onChange(rows.filter((_, j) => j !== i))}
        canRemove={() => rows.length > 1}
        onAdd={fixed || !blank ? undefined : () => onChange([...rows, { ...blank }])}
        onInsert={
          fixed || !blank
            ? undefined
            : (i) => onChange([...rows.slice(0, i + 1), { ...blank }, ...rows.slice(i + 1)])
        }
        isRowEmpty={fixed ? undefined : isEmpty}
        // Rows are keyed by position, and line order has no field of its own here: no reordering.
        onPaste={
          fixed || !blank
            ? undefined
            : ({ row, field, cells }) => {
                const start = /^\d+$/.test(field) ? (editable[Number(field)]?.key ?? '') : field;
                const r = pasteIntoRows(rows, row, start, cells, pasteFields, () => ({ ...blank }));
                onChange(r.rows);
                return r.count;
              }
        }
        addLabel={addLabel}
        below={
          fixed || !blank ? undefined : (
            <span className="text-caption text-fg-muted">
              {rows.length} {rows.length === 1 ? 'line' : 'lines'} · paste cells from Excel to fill lines
            </span>
          )
        }
      />
      {listErrors && errors && Object.keys(errors).length ? (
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
  name,
  error,
}: {
  label: string;
  spec: LookupSpec;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  hint?: string;
  /** Field name for validation (error summary links, blur checks). */
  name?: string;
  error?: string;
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
      name={name}
      error={error}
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
