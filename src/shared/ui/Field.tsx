import clsx from 'clsx';
import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export const inputClasses =
  'block w-full rounded-lg border border-border bg-surface px-3 text-body-s text-fg shadow-xs placeholder:text-fg-muted ' +
  'transition-colors hover:border-border-strong focus:border-fg focus:outline-none focus:ring-4 focus:ring-fg/5 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-muted aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/10';

/**
 * UX-008-A form conventions. Inside a form that opts in (DocumentForm, FormLayout or <MarkOptional>),
 * a field that is not required shows "(optional)" after its label; required fields carry no asterisk
 * (they are checked on blur and on save instead). Outside such forms (filters, toolbars) labels stay plain.
 */
const MarkOptionalContext = createContext(false);

export function MarkOptional({ children, on = true }: { children: ReactNode; on?: boolean }) {
  return <MarkOptionalContext.Provider value={on}>{children}</MarkOptionalContext.Provider>;
}

/** The "(optional)" suffix: visual only, so the field's accessible name stays its label. */
export function OptionalTag() {
  return (
    <span aria-hidden="true" className="ml-1 font-normal text-fg-muted" data-optional="">
      (optional)
    </span>
  );
}

/** Whether a label should say "(optional)" in the current form. */
export function useOptionalLabel(
  label: string,
  o: { required?: boolean; inactive?: boolean; optional?: boolean },
) {
  const mark = useContext(MarkOptionalContext);
  if (/\(optional\)/i.test(label)) return false;
  if (o.optional !== undefined) return o.optional;
  return mark && !o.required && !o.inactive;
}

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
  labelAside?: ReactNode;
  /** The field's name for validation (error summary links and blur checks): `data-field-name`. */
  name?: string;
  /** Force or hide the "(optional)" tag (default: shown in marked forms when not required). */
  optional?: boolean;
  /** Disabled / read-only / always-filled fields are never "(optional)". */
  inactive?: boolean;
  /** Use this id for the control (otherwise one is generated). */
  id?: string;
}

export function FieldShell({
  label,
  error,
  hint,
  required,
  className,
  children,
  labelAside,
  name,
  optional,
  inactive,
  id: givenId,
}: FieldShellProps) {
  const autoId = useId();
  const id = givenId ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  const showOptional = useOptionalLabel(label, { required, inactive, optional });
  return (
    <div
      className={clsx('space-y-1.5', className)}
      data-field=""
      data-field-name={name || undefined}
      data-required={required ? '' : undefined}
      data-invalid={error ? '' : undefined}
    >
      <div className="flex min-h-5 items-center justify-between gap-2" data-field-label="">
        <label htmlFor={id} className="text-body-s font-medium text-fg">
          {label}
          {showOptional ? <OptionalTag /> : null}
        </label>
        {labelAside}
      </div>
      {children({ id, describedBy })}
      {hint && !error ? (
        <p id={hintId} className="text-caption text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errId} role="alert" className="text-caption font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type Common = {
  label: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
  labelAside?: ReactNode;
  /** Force or hide "(optional)" after the label. */
  optional?: boolean;
};

export function TextField({
  label,
  error,
  hint,
  className,
  labelAside,
  optional,
  ref,
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      required={rest.required}
      className={className}
      labelAside={labelAside}
      name={rest.name}
      optional={optional}
      inactive={rest.disabled || rest.readOnly}
      id={rest.id}
    >
      {({ id, describedBy }) => (
        <input
          ref={ref}
          id={id}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={clsx(inputClasses, 'h-10')}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

export function SelectField({
  label,
  error,
  hint,
  className,
  options,
  placeholder,
  labelAside,
  optional,
  ref,
  ...rest
}: Common &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: { value: string; label: string }[];
    placeholder?: string;
    ref?: Ref<HTMLSelectElement>;
  }) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      required={rest.required}
      className={className}
      labelAside={labelAside}
      name={rest.name}
      optional={optional}
      // A list without an empty choice always has a value: never "(optional)".
      inactive={rest.disabled || (!placeholder && !options.some((o) => o.value === ''))}
      id={rest.id}
    >
      {({ id, describedBy }) => (
        <select
          ref={ref}
          id={id}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={clsx(inputClasses, 'h-10 pr-8')}
          {...rest}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

export function TextareaField({
  label,
  error,
  hint,
  className,
  labelAside,
  optional,
  ref,
  ...rest
}: Common & TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      required={rest.required}
      className={className}
      labelAside={labelAside}
      name={rest.name}
      optional={optional}
      inactive={rest.disabled || rest.readOnly}
      id={rest.id}
    >
      {({ id, describedBy }) => (
        <textarea
          ref={ref}
          id={id}
          rows={3}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          className={clsx(inputClasses, 'py-2')}
          {...rest}
        />
      )}
    </FieldShell>
  );
}
