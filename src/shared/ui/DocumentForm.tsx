import { useNavigate } from '@tanstack/react-router';
import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, type FormHTMLAttributes, type ReactNode } from 'react';
import { Button, ButtonLink } from './Button';
import { useDiscardGuard } from './ConfirmDialog';
import { MarkOptional, OptionalTag } from './Field';
import { FormErrorSummary, type FormErrorSummaryProps } from './FormValidation';
import { formKeyAction, type FormAction } from './grid-keys';
import { Kbd, MOD, claimFormKeys } from './shortcuts';

/**
 * Document form building blocks (UX-002-C, revised by UX-008-A):
 * - `DocumentForm` / `FormLayout`: labels sit ABOVE their fields everywhere; fields flow on a
 *   responsive two-column grid (one column on phones). Optional fields say "(optional)"; required
 *   fields carry no asterisk and are checked on blur and on save.
 * - `FormSection`: a titled group separated by a hairline; its fields use the two-column grid.
 * - `FormGrid`: the same grid for forms that are not split into sections (dialogs).
 * - `FormRow`: a labelled row for content that is not a single input (radio groups, read-only values).
 * - `TotalsPanel`: right-aligned totals from figures the form or the API provides.
 * - `FormFooter`: Cancel · Save as draft · primary at the right, utilities at the left; keyboard
 *   shortcuts (Ctrl/⌘+S, Ctrl/⌘+Enter, Esc) and "Discard changes?" when something changed.
 */

/** The two-column field grid (one column on phones). Put `fullRow` on a field to span both columns. */
export const formGridClass = 'form-grid';
/** A field or block that takes the whole row of the form grid. */
export const fullRow = 'md:col-span-2';
/**
 * Formerly lined content up with the field column of label-left rows. With labels above fields it
 * makes a block (customer card, note under a field) take the full row of the grid.
 */
export const fieldColumn = fullRow;

export function DocumentForm({
  className,
  children,
  footer,
  errorSummary,
  ...rest
}: FormHTMLAttributes<HTMLFormElement> & {
  footer?: ReactNode;
  /** The error summary (useFormValidation().summary): shown above the form when something needs fixing. */
  errorSummary?: FormErrorSummaryProps;
}) {
  return (
    <form noValidate className={clsx('doc-form space-y-4', className)} {...rest}>
      {errorSummary ? <FormErrorSummary {...errorSummary} /> : null}
      <MarkOptional>
        <div
          className={clsx(
            'rounded-2xl border border-border-subtle bg-surface shadow-xs',
            '[&>[data-form-section]+[data-form-section]]:border-t [&>[data-form-section]+[data-form-section]]:border-border-subtle',
          )}
        >
          {children}
        </div>
      </MarkOptional>
      {footer}
    </form>
  );
}

/** A `.doc-form` area that is not itself a <form> (e.g. inside a dialog's form). */
export function FormLayout({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={clsx('doc-form space-y-6', className)}>
      <MarkOptional>{children}</MarkOptional>
    </div>
  );
}

/** Fields on the two-column grid (one column on phones). */
export function FormGrid({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx(formGridClass, className)}>{children}</div>;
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
  /** Full-width content (item table); otherwise fields use the two-column grid. */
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
      <div className={clsx(wide ? 'space-y-4' : clsx(formGridClass, 'max-w-3xl'))}>{children}</div>
    </section>
  );
}

/** A labelled row (label above) for content that is not a single labelled input. */
export function FormRow({
  label,
  required,
  optional,
  children,
  className,
  htmlFor,
  name,
  error,
  full,
}: {
  label: string;
  required?: boolean;
  /** Say "(optional)" after the label. */
  optional?: boolean;
  children: ReactNode;
  className?: string;
  /** The control the label names (omit for groups; the label then names the group). */
  htmlFor?: string;
  /** Field name for validation (error summary links, blur checks). */
  name?: string;
  error?: string;
  /** Take the whole row of the form grid. */
  full?: boolean;
}) {
  const id = useId();
  const errId = `${id}-err`;
  const text = (
    <>
      {label}
      {optional && !required ? <OptionalTag /> : null}
    </>
  );
  return (
    <div
      className={clsx('space-y-1.5', full && fullRow, className)}
      data-field=""
      data-field-name={name}
      data-required={required ? '' : undefined}
      role={htmlFor ? undefined : 'group'}
      aria-labelledby={htmlFor ? undefined : id}
      aria-describedby={!htmlFor && error ? errId : undefined}
    >
      <div className="flex min-h-5 items-center" data-field-label="">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-body-s font-medium text-fg">
            {text}
          </label>
        ) : (
          <span id={id} className="text-body-s font-medium text-fg">
            {text}
          </span>
        )}
      </div>
      <div>{children}</div>
      {error ? (
        <p id={errId} role="alert" className="text-caption font-medium text-danger">
          {error}
        </p>
      ) : null}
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
  /** The id of the form a submit button belongs to, when the footer is outside it (dialog footers). */
  form?: string;
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  title?: string;
}

const KEY_HINT: Record<FormAction, string> = { draft: `${MOD}+S`, primary: `${MOD}+Enter`, cancel: 'Esc' };
const ARIA_KEYS: Record<FormAction, string> = {
  draft: 'Control+S Meta+S',
  primary: 'Control+Enter Meta+Enter',
  cancel: 'Escape',
};
const withKey = (title: string | undefined, label: string, a: FormAction) =>
  `${title ?? label} (${KEY_HINT[a]})`;

/** True when a list, menu or another dialog is open over the form, so its keys are not ours. */
function keysBlocked(footer: HTMLElement): boolean {
  const ae = document.activeElement;
  // An open popup's trigger blocks the keys; a section's show/hide (disclosure) toggle does not.
  if (ae?.getAttribute('aria-expanded') === 'true' && !ae.hasAttribute('data-disclosure')) return true;
  // An open combobox list or menu (both are only rendered while open).
  const popups = document.querySelectorAll<HTMLElement>('[role="menu"], ul[role="listbox"]');
  if (Array.from(popups).some((p) => p.offsetParent !== null || p.style.position === 'fixed')) return true;
  const scope = footer.closest('dialog');
  if (scope) {
    if (!scope.open) return true;
    // A dialog opened from inside this one (e.g. "Discard changes?", shortcut help).
    if (scope.querySelector('dialog[open]')) return true;
    return !!ae && ae !== document.body && !scope.contains(ae);
  }
  return !!document.querySelector('dialog[open]');
}

/**
 * The footer of a document form or dialog form. Cancel · Save as draft · primary sit at the right
 * (on phones they stack with the primary first); the optional summary (e.g. the total), utilities
 * (`extra`, e.g. shortcut help) and a keyboard hint sit at the left.
 *
 * Keyboard (on by default): Ctrl/⌘+S runs "Save as draft", Ctrl/⌘+Enter the primary action (or the
 * only save), Esc cancels. With `dirty`, Cancel and Esc first ask "Discard changes?".
 */
export function FormFooter({
  saveDraft,
  primary,
  cancel,
  summary,
  extra,
  sticky = true,
  dirty = false,
  keyboard = true,
  plain = false,
}: {
  saveDraft?: FooterAction;
  primary?: FooterAction;
  cancel: { label?: string; to?: string; params?: Record<string, string>; onClick?: () => void };
  summary?: ReactNode;
  /** Small helpers at the left (e.g. keyboard shortcuts help). */
  extra?: ReactNode;
  /** Off inside dialogs, whose footer is already fixed. */
  sticky?: boolean;
  /** The form has unsaved changes: Cancel and Esc ask "Discard changes?" first. */
  dirty?: boolean;
  /** Ctrl/⌘+S, Ctrl/⌘+Enter and Esc shortcuts. */
  keyboard?: boolean;
  /** No rule or padding of its own: for a Dialog's footer slot, which already has them. */
  plain?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { guard, dialog, asking } = useDiscardGuard(dirty);
  const leave = () => {
    if (cancel.to) void navigate({ to: cancel.to as never, params: cancel.params as never });
    else cancel.onClick?.();
  };
  const run = useRef<(a: FormAction) => void>(() => undefined);
  const runNow = (a: FormAction) => {
    if (a === 'cancel') return guard(leave);
    const btn =
      ref.current?.querySelector<HTMLButtonElement>(`[data-footer-action="${a}"]`) ??
      (a === 'primary'
        ? ref.current?.querySelector<HTMLButtonElement>('[data-footer-action="draft"]')
        : null);
    if (btn && !btn.disabled) btn.click();
  };
  const has = useRef({ draft: false, primary: false, asking: false });
  // The key handler reads the latest actions (kept out of render, as refs must be).
  useLayoutEffect(() => {
    run.current = runNow;
    has.current = { draft: !!saveDraft, primary: !!primary, asking };
  });
  useEffect(() => {
    if (!keyboard) return;
    const release = claimFormKeys();
    const onKey = (e: KeyboardEvent) => {
      const el = ref.current;
      if (!el || e.defaultPrevented || e.isComposing) return;
      const a = formKeyAction(e, {
        hasDraft: has.current.draft,
        hasPrimary: has.current.primary,
        hasCancel: true,
        blocked: has.current.asking || keysBlocked(el),
      });
      if (!a) return;
      e.preventDefault();
      run.current(a);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      release();
    };
  }, [keyboard]);

  const btn = (a: FooterAction, variant: 'primary' | 'secondary', key: FormAction) => (
    <Button
      type={a.submit ? 'submit' : 'button'}
      form={a.form}
      variant={variant}
      busy={a.busy}
      disabled={a.disabled}
      icon={a.icon}
      title={keyboard ? withKey(a.title, a.label, key) : a.title}
      aria-keyshortcuts={keyboard ? ARIA_KEYS[key] : undefined}
      data-footer-action={key}
      onClick={a.onClick}
      className="w-full sm:w-auto"
    >
      {a.label}
    </Button>
  );
  // Ctrl/⌘+Enter runs the primary action, or the only save when there is no primary.
  const enterRuns = primary ?? saveDraft;
  const cancelLabel = cancel.label ?? 'Cancel';
  const cancelTitle = keyboard ? `${cancelLabel} (Esc)` : undefined;
  return (
    <div
      ref={ref}
      data-form-footer=""
      className={clsx(
        plain && 'w-full',
        !plain &&
          sticky &&
          '-mx-4 border-t border-border-subtle bg-surface/95 px-4 py-3 backdrop-blur sm:sticky sm:bottom-0 sm:z-20 sm:shadow-[0_-8px_24px_rgb(26_26_26/0.06)] lg:-mx-8 lg:px-8',
        !plain && !sticky && 'border-t border-border-subtle pt-4',
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {summary || extra ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-body-s sm:mr-auto">
            {extra ? <div className="hidden items-center gap-2 sm:flex">{extra}</div> : null}
            {summary ? <div className="min-w-0">{summary}</div> : null}
          </div>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row sm:items-center">
          {cancel.to ? (
            <ButtonLink
              to={cancel.to as never}
              params={cancel.params as never}
              variant="ghost"
              title={cancelTitle}
              aria-keyshortcuts={keyboard ? ARIA_KEYS.cancel : undefined}
              className="w-full sm:w-auto"
              onClick={(e) => {
                if (!dirty) return;
                e.preventDefault();
                guard(leave);
              }}
            >
              {cancelLabel}
            </ButtonLink>
          ) : (
            <Button
              type="button"
              variant="ghost"
              title={cancelTitle}
              aria-keyshortcuts={keyboard ? ARIA_KEYS.cancel : undefined}
              className="w-full sm:w-auto"
              onClick={() => guard(leave)}
            >
              {cancelLabel}
            </Button>
          )}
          {saveDraft ? btn(saveDraft, primary ? 'secondary' : 'primary', 'draft') : null}
          {primary ? btn(primary, 'primary', 'primary') : null}
        </div>
      </div>
      {keyboard ? (
        // A quiet reminder of the keys under the buttons (desktop only; phones have no keyboard).
        <p
          className="mt-1.5 hidden items-center justify-end gap-1 text-[11px] text-fg-muted lg:flex"
          data-shortcut-hint=""
        >
          {saveDraft ? (
            <>
              <Kbd>{MOD}</Kbd>
              <Kbd>S</Kbd>
              <span className="mr-2.5">{saveDraft.label.toLowerCase()}</span>
            </>
          ) : null}
          {enterRuns && enterRuns !== saveDraft ? (
            <>
              <Kbd>{MOD}</Kbd>
              <Kbd>Enter</Kbd>
              <span className="mr-2.5">{enterRuns.label.toLowerCase()}</span>
            </>
          ) : null}
          <Kbd>Esc</Kbd>
          <span>{cancelLabel.toLowerCase()}</span>
        </p>
      ) : null}
      {dialog}
    </div>
  );
}
