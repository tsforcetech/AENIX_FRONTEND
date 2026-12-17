import clsx from 'clsx';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { FormSection, fullRow } from './DocumentForm';
import { FieldShell, inputClasses } from './Field';

/**
 * UX-008-B entry-screen helpers, built only on the shared form pieces (FormSection, FieldShell):
 * - `NumberedSection`: a titled form section whose heading carries its step number (1 Customer ·
 *   2 Details · 3 Items · 4 Terms and notes). Put `numberedForm` on the DocumentForm.
 * - `MoreDetails`: a collapsed section for rarely used fields.
 * - `Segmented`: a two- or three-way switch (radio group) the same height as the other fields.
 * - `DateField`: a date input with optional preset chips under it (e.g. "Valid for 7 / 15 / 30 days").
 */

/** Put on the DocumentForm (className) so NumberedSection headings count 1, 2, 3 … */
export const numberedForm = '[counter-reset:docstep]';

const numbered = clsx(
  '[counter-increment:docstep]',
  '[&>div:first-child_h2]:flex [&>div:first-child_h2]:items-center [&>div:first-child_h2]:gap-2.5',
  '[&>div:first-child_h2]:before:inline-flex [&>div:first-child_h2]:before:size-6 [&>div:first-child_h2]:before:shrink-0',
  '[&>div:first-child_h2]:before:items-center [&>div:first-child_h2]:before:justify-center [&>div:first-child_h2]:before:rounded-full',
  '[&>div:first-child_h2]:before:bg-surface-muted [&>div:first-child_h2]:before:text-caption [&>div:first-child_h2]:before:font-semibold',
  '[&>div:first-child_h2]:before:text-fg-secondary [&>div:first-child_h2]:before:content-[counter(docstep)]',
);

export function NumberedSection({
  className,
  ...props
}: Parameters<typeof FormSection>[0] & { title: string }) {
  return <FormSection {...props} className={clsx(numbered, className)} />;
}

/** A collapsed section for rarely used fields; "Show" opens it. */
export function MoreDetails({
  title = 'More details',
  summary,
  children,
  defaultOpen = false,
}: {
  title?: string;
  /** What is inside, e.g. "Source, enquiry type and branch". */
  summary: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <FormSection
      title={title}
      description={summary}
      className={clsx(!open && '[&>div:last-child]:hidden')}
      aside={
        <button
          type="button"
          data-disclosure
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-caption font-medium text-fg-secondary transition-colors hover:bg-surface-muted hover:text-fg"
        >
          {open ? 'Hide' : 'Show'}
          <span className="sr-only"> {title.toLowerCase()}</span>
          {open ? (
            <ChevronUp aria-hidden="true" className="size-4" />
          ) : (
            <ChevronDown aria-hidden="true" className="size-4" />
          )}
        </button>
      }
    >
      <div id={id} className={clsx('form-grid', fullRow)}>
        {open ? children : null}
      </div>
    </FormSection>
  );
}

/** A segmented switch (radio group): one row, same height as a field, the chosen segment filled. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  /** Accessible name of the group (shown by the surrounding FormRow label). */
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  className?: string;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx(
        'inline-flex h-10 w-full rounded-lg border border-border bg-surface-muted p-1 shadow-xs',
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <label
            key={o.value}
            className={clsx(
              'relative flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-body-s font-medium transition-colors',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/30',
              on ? 'bg-surface text-fg shadow-sm' : 'text-fg-secondary hover:text-fg',
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={on}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            <span className="truncate">{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export interface DatePreset {
  label: string;
  /** The date the chip sets (yyyy-mm-dd). */
  value: string;
  /** Accessible name when the visible label is short (e.g. "Valid for 30 days"). */
  ariaLabel?: string;
}

/**
 * A labelled date input; optional preset chips sit under it in the field column. The chip whose date
 * is the current value is shown as chosen.
 */
export function DateField({
  label,
  value,
  onChange,
  presets,
  presetsLabel,
  error,
  hint,
  required,
  optional,
  className,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  presets?: DatePreset[];
  /** Name of the chip group, e.g. "Quick validity". */
  presetsLabel?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  optional?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      required={required}
      name={rest.name}
      optional={optional}
      inactive={rest.disabled || rest.readOnly}
      className={className}
    >
      {({ id, describedBy }) => (
        <>
          <input
            id={id}
            type="date"
            required={required}
            aria-invalid={!!error || undefined}
            aria-describedby={describedBy}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={clsx(inputClasses, 'h-10')}
            {...rest}
          />
          {presets?.length ? (
            <div
              role="group"
              aria-label={presetsLabel ?? `${label}: quick choices`}
              className="flex flex-wrap gap-1.5"
            >
              {presets.map((p) => {
                const on = p.value === value;
                return (
                  <button
                    key={p.label}
                    type="button"
                    aria-label={p.ariaLabel}
                    aria-pressed={on}
                    onClick={() => onChange(p.value)}
                    className={clsx(
                      'inline-flex h-7 items-center rounded-full border px-3 text-caption font-medium transition-colors',
                      on
                        ? 'border-fg bg-fg text-surface'
                        : 'border-border bg-surface text-fg-secondary hover:border-border-strong hover:text-fg',
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </>
      )}
    </FieldShell>
  );
}

/** A read-only value shown in the same field style (e.g. the customer of a saved document). */
export function ReadOnlyField({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: string;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <FieldShell label={label} hint={hint} inactive className={className}>
      {({ id, describedBy }) => (
        <input
          id={id}
          readOnly
          aria-describedby={describedBy}
          value={value}
          className={clsx(inputClasses, 'h-10 bg-surface-muted text-fg-secondary')}
        />
      )}
    </FieldShell>
  );
}
