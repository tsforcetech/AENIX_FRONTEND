import clsx from 'clsx';
import { Check, ChevronsUpDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { FieldShell, inputClasses } from './Field';

export interface ComboOption {
  value: string;
  label: string;
  /** Secondary text shown under the label (and searched). */
  hint?: string;
  /** Extra search terms (codes, synonyms). */
  keywords?: string;
}

/**
 * Type-ahead picker (WAI-ARIA 1.2 combobox). Type to filter, ↑/↓ to move, Enter or Tab to pick,
 * Esc to close. When the list is closed, Enter/↑/↓ bubble to the parent (e.g. a line grid).
 * The popup is position:fixed so it is never clipped by scrolling table containers.
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Type to search…',
  ariaLabel,
  id,
  invalid,
  describedBy,
  className,
  inputProps,
  required,
  disabled,
  action,
}: {
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  inputProps?: Record<string, string | number | undefined>;
  /** Announced to assistive technology. */
  required?: boolean;
  disabled?: boolean;
  /** An extra entry at the end of the list (e.g. "+ Create new customer"); Enter or a click runs it. */
  action?: { label: string; onSelect: () => void };
}) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const listId = `${autoId}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // null = show selected label
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
  } | null>(null);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = (query ?? '').trim().toLowerCase();
    if (!q) return options;
    const words = q.split(/\s+/);
    // Rank: label starts with the text, then a word in the label starts with it, then anywhere.
    const rank = (o: ComboOption) => {
      const label = o.label.toLowerCase();
      if (label.startsWith(q)) return 0;
      if (label.split(/[\s·/,-]+/).some((w) => w.startsWith(words[0]!))) return 1;
      return 2;
    };
    return options
      .filter((o) => {
        const hay = `${o.label} ${o.hint ?? ''} ${o.keywords ?? ''}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .map((o, i) => ({ o, i, r: rank(o) }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .map((x) => x.o);
  }, [options, query]);

  // Keep the highlighted option visible while moving with the arrow keys.
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open, listId]);

  useLayoutEffect(() => {
    if (!open || !inputRef.current) return;
    const place = () => {
      const r = inputRef.current!.getBoundingClientRect();
      const width = Math.max(r.width, 260);
      // Open upwards when the list (max 18rem) would run off the bottom of the window.
      const below = window.innerHeight - r.bottom;
      if (below < 300 && r.top > below)
        setRect({ left: r.left, bottom: window.innerHeight - r.top + 4, width });
      else setRect({ left: r.left, top: r.bottom + 4, width });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  // The action entry follows the options; `active === filtered.length` highlights it.
  const count = filtered.length + (action ? 1 : 0);
  const runAction = () => {
    setQuery(null);
    setOpen(false);
    action?.onSelect();
  };
  const pick = (o: ComboOption | undefined) => {
    if (o) onChange(o.value);
    setQuery(null);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && (open || e.altKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (!open) setOpen(true);
      else setActive((i) => Math.min(i + 1, count - 1));
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      e.stopPropagation();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      e.stopPropagation();
      if (action && active === filtered.length) runAction();
      else pick(filtered[active]);
    } else if (e.key === 'Tab' && open && query) {
      pick(filtered[active]); // typing then Tab picks the highlighted match and moves on
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setQuery(null);
      setOpen(false);
    }
  };

  return (
    <div className={clsx('relative', className)}>
      <input
        ref={inputRef}
        id={inputId}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active < count ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        disabled={disabled}
        autoComplete="off"
        placeholder={selected ? undefined : placeholder}
        value={query ?? selected?.label ?? ''}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={(e) => e.currentTarget.select()}
        onClick={() => {
          if (!open) {
            // Re-opening starts from the selected option so the list does not jump to the top.
            const at = filtered.findIndex((o) => o.value === value);
            setActive(at >= 0 ? at : 0);
          }
          setOpen(true);
        }}
        onBlur={() => {
          // Allow option mousedown to run first.
          setTimeout(() => {
            setOpen(false);
            setQuery(null);
          }, 120);
        }}
        onKeyDown={onKeyDown}
        className={clsx(inputClasses, 'h-10 pr-8')}
        {...inputProps}
      />
      <ChevronsUpDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
      />
      {open && rect ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel ?? 'Options'}
          style={{
            position: 'fixed',
            left: rect.left,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
          }}
          className="z-50 max-h-72 overflow-y-auto rounded-xl border border-border-subtle bg-surface p-1 shadow-2xl"
        >
          {filtered.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-body-s text-fg-muted">
              {options.length === 0
                ? 'No options available'
                : `No matches for “${(query ?? '').trim()}” — try a code or part of the name`}
            </li>
          ) : null}
          {filtered.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              data-value={o.value}
              aria-selected={o.value === value}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={clsx(
                'flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-body-s',
                i === active && 'bg-surface-muted',
              )}
            >
              <Check
                aria-hidden="true"
                className={clsx('mt-0.5 size-4 shrink-0', o.value === value ? 'text-brand' : 'invisible')}
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">{o.label}</span>
                {o.hint ? <span className="block truncate text-caption text-fg-muted">{o.hint}</span> : null}
              </span>
            </li>
          ))}
          {action ? (
            <li role="presentation" aria-hidden="true" className="mx-2 my-1 border-t border-border-subtle" />
          ) : null}
          {action ? (
            <li
              id={`${listId}-${filtered.length}`}
              role="option"
              aria-selected={false}
              data-action=""
              onMouseDown={(e) => {
                e.preventDefault();
                runAction();
              }}
              onMouseEnter={() => setActive(filtered.length)}
              className={clsx(
                'flex cursor-pointer items-center rounded-lg py-2 pl-9 pr-3 text-body-s font-medium text-brand',
                active === filtered.length && 'bg-surface-muted',
              )}
            >
              {action.label}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** Labelled combobox with error/hint (form field). */
export function ComboboxField({
  label,
  error,
  hint,
  required,
  className,
  name,
  optional,
  labelAside,
  ...props
}: Omit<Parameters<typeof Combobox>[0], 'id' | 'ariaLabel' | 'invalid' | 'describedBy'> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  /** Field name for validation (error summary links, blur checks). */
  name?: string;
  optional?: boolean;
  labelAside?: ReactNode;
}) {
  return (
    <FieldShell
      label={label}
      error={error}
      hint={hint}
      required={required}
      className={className}
      name={name}
      optional={optional}
      inactive={props.disabled}
      labelAside={labelAside}
    >
      {({ id, describedBy }) => (
        <Combobox id={id} invalid={!!error} describedBy={describedBy} required={required} {...props} />
      )}
    </FieldShell>
  );
}
