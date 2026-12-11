import clsx from 'clsx';
import { useId, type FormHTMLAttributes, type ReactNode } from 'react';
import { Button, ButtonLink } from './Button';

/**
 * UX-002-C document form building blocks (industry-standard "new / edit document" layout):
 * - `DocumentForm` / `FormLayout`: a `.doc-form` area where every labelled field sits label-left /
 *   field-right on wide screens (180px label column, required labels in brand red with *) and stacks on
 *   phones. Existing fields (TextField, SelectField, Combobox, PickField, LookupPick, AutoNumberField)
 *   follow it with no changes.
 * - `FormSection`: a titled group separated by a hairline, not a heavy card.
 * - `FormRow`: the same label-left row for custom content (radio groups, read-only values, buttons).
 * - `TotalsPanel`: right-aligned totals (Sub total, Discount, VAT, Total) from figures the form or the
 *   API provides; it never works out tax itself.
 * - `FormFooter`: the sticky bar — "Save as draft" (secondary), one primary save-and-continue action
 *   where the API has that chain, and "Cancel".
 */

export function DocumentForm({
  className,
  children,
  footer,
  ...rest
}: FormHTMLAttributes<HTMLFormElement> & { footer?: ReactNode }) {
  return (
    <form noValidate className={clsx('doc-form space-y-0', className)} {...rest}>
      <div
        className={clsx(
          'rounded-2xl border border-border-subtle bg-surface shadow-xs',
          '[&>[data-form-section]+[data-form-section]]:border-t [&>[data-form-section]+[data-form-section]]:border-border-subtle',
        )}
      >
        {children}
      </div>
      {footer}
    </form>
  );
}

/** Lines content up with the field column of label-left rows (e.g. a note under a field). */
export const fieldColumn = 'md:pl-[204px]';

/** A `.doc-form` area that is not itself a <form> (e.g. inside a dialog's form). */
export function FormLayout({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('doc-form space-y-6', className)}>{children}</div>;
}

export function FormSection({
  title,
  description,
  children,
  className,
  wide,
  aside,
}: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Full-width content (item table); otherwise fields are kept to a readable width. */
  wide?: boolean;
  /** Right-aligned content next to the title (e.g. "Add package"). */
  aside?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      data-form-section=""
      aria-labelledby={title ? id : undefined}
      className={clsx('space-y-4 px-5 py-5 sm:px-6', className)}
    >
      {title ? (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id={id} className="text-body font-semibold text-fg">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-caption text-fg-muted">{description}</p> : null}
          </div>
          {aside ? <div className="flex flex-wrap items-center gap-2">{aside}</div> : null}
        </div>
      ) : null}
      <div className={clsx(wide ? 'space-y-4' : 'max-w-2xl space-y-3.5')}>{children}</div>
    </section>
  );
}

/** A label-left row for content that is not a single labelled input. */
export function FormRow({
  label,
  required,
  children,
  className,
  htmlFor,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
  /** The control the label names (omit for groups; the label then names the group). */
  htmlFor?: string;
}) {
  const id = useId();
  const labelEl = htmlFor ? (
    <label htmlFor={htmlFor} className="text-body-s font-medium text-fg">
      {label}
      {required ? (
        <span aria-hidden="true" className="ml-0.5 text-brand">
          *
        </span>
      ) : null}
    </label>
  ) : (
    <span id={id} className="text-body-s font-medium text-fg">
      {label}
      {required ? (
        <span aria-hidden="true" className="ml-0.5 text-brand">
          *
        </span>
      ) : null}
    </span>
  );
  return (
    <div
      className={clsx('space-y-1.5', className)}
      data-field=""
      data-required={required ? '' : undefined}
      role={htmlFor ? undefined : 'group'}
      aria-labelledby={htmlFor ? undefined : id}
    >
      <div className="flex items-center [&_label]:text-inherit" data-field-label="">
        {labelEl}
      </div>
      <div>{children}</div>
    </div>
  );
}

export interface TotalRow {
  label: string;
  value: ReactNode;
  /** The grand total line (bold, with a rule above). */
  total?: boolean;
  /** Text instead of a figure (e.g. "Calculated when saved"). */
  muted?: boolean;
}

/** Right-aligned totals panel. Only shows figures it is given; notes go below the list. */
export function TotalsPanel({
  rows,
  note,
  className,
  label = 'Totals',
}: {
  rows: TotalRow[];
  note?: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('ml-auto w-full max-w-sm rounded-xl bg-surface-muted px-5 py-4', className)}
      data-totals=""
    >
      <dl className="space-y-2 text-body-s">
        {rows.map((r) => (
          <div
            key={r.label}
            className={clsx(
              'flex items-baseline justify-between gap-4',
              r.total && 'border-t border-border pt-2.5 text-body font-semibold',
            )}
          >
            <dt className={r.total ? 'text-fg' : 'text-fg-secondary'}>{r.label}</dt>
            <dd className={clsx('text-right tabular-nums', r.muted && 'text-caption text-fg-muted')}>
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
      {note ? <div className="mt-2 text-caption text-fg-muted">{note}</div> : null}
    </div>
  );
}

export interface FooterAction {
  label: string;
  onClick?: () => void;
  /** Submits the surrounding form (Enter in a field triggers it). */
  submit?: boolean;
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  title?: string;
}

/**
 * The sticky footer of a document form: "Save as draft" · primary · "Cancel" on the left (where the eye
 * ends after the item table), optional summary (e.g. the total) on the right.
 */
export function FormFooter({
  saveDraft,
  primary,
  cancel,
  summary,
  extra,
  sticky = true,
}: {
  saveDraft?: FooterAction;
  primary?: FooterAction;
  cancel: { label?: string; to?: string; params?: Record<string, string>; onClick?: () => void };
  summary?: ReactNode;
  /** Small helpers after Cancel (e.g. keyboard shortcuts). */
  extra?: ReactNode;
  /** Off inside dialogs, whose footer is already fixed. */
  sticky?: boolean;
}) {
  const btn = (a: FooterAction, variant: 'primary' | 'secondary') => (
    <Button
      type={a.submit ? 'submit' : 'button'}
      variant={variant}
      busy={a.busy}
      disabled={a.disabled}
      icon={a.icon}
      title={a.title}
      onClick={a.onClick}
    >
      {a.label}
    </Button>
  );
  return (
    <div
      data-form-footer=""
      className={clsx(
        sticky &&
          'sticky bottom-0 z-20 -mx-4 border-t border-border-subtle bg-surface/95 px-4 py-3 shadow-[0_-8px_24px_rgb(26_26_26/0.06)] backdrop-blur lg:-mx-8 lg:px-8',
        !sticky && 'border-t border-border-subtle pt-4',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {saveDraft ? btn(saveDraft, primary ? 'secondary' : 'primary') : null}
          {primary ? btn(primary, 'primary') : null}
          {cancel.to ? (
            <ButtonLink to={cancel.to as never} params={cancel.params as never} variant="ghost">
              {cancel.label ?? 'Cancel'}
            </ButtonLink>
          ) : (
            <Button type="button" variant="ghost" onClick={cancel.onClick}>
              {cancel.label ?? 'Cancel'}
            </Button>
          )}
          {extra}
        </div>
        {summary ? <div className="ml-auto min-w-0 text-body-s">{summary}</div> : null}
      </div>
    </div>
  );
}
