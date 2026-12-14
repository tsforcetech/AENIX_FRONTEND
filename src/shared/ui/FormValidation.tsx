import { AlertCircle } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type FormEvent } from 'react';
import {
  failing,
  fieldNameOf,
  findField,
  fixCountTitle,
  focusField,
  problemFieldErrors,
  serverErrorFor,
  type ErrorItem,
  type Rules,
} from './form-validation';

/**
 * UX-008-A validation as you go:
 * - a field shows its message after it was left (blur), then follows every change;
 * - Save checks every rule, shows the error summary at the top of the form and moves focus to it;
 * - server field errors (ProblemDetails `errors`) land on the same fields and in the same summary.
 *
 * Forms keep their own rules (built every render from current values) and pass `error(name)` to
 * the field with the same `name`. Spread `formProps` on the <form> so blur and typing are tracked.
 */
export interface FormValidation {
  /** The message to show under field `name` now (touched or after a save attempt), if any. */
  error: (name: string) => string | undefined;
  /**
   * Check every rule. Pass `rules` when the action needs a different set than the render-time one
   * (e.g. "Save and submit" is stricter than "Save as draft"); keep the form's state in step (the next
   * render's rules should be the same set) so messages keep following changes.
   */
  validate: (rules?: Rules) => boolean;
  /** Mark a field as visited (fields that are not inside the <form>, e.g. a dialog footer). */
  touch: (name: string) => void;
  /** Forget visits and the save attempt (e.g. after a successful save that keeps the form open). */
  reset: () => void;
  formProps: {
    onBlur: (e: FocusEvent<HTMLElement>) => void;
    onInput: (e: FormEvent<HTMLElement>) => void;
  };
  summary: FormErrorSummaryProps;
  /** Messages currently listed in the summary. */
  items: ErrorItem[];
}

export function useFormValidation(rules: Rules, opts: { serverError?: unknown } = {}): FormValidation {
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  // Server messages stay until the field is changed or the form is saved again.
  const [cleared, setCleared] = useState<ReadonlySet<string>>(() => new Set());
  const serverError = opts.serverError;
  const [seenServer, setSeenServer] = useState<unknown>(undefined);
  if (serverError !== seenServer) {
    setSeenServer(serverError);
    setCleared(new Set());
    if (serverError && Object.keys(problemFieldErrors(serverError)).length) setFocusTick((t) => t + 1);
  }
  const server = problemFieldErrors(serverError);
  for (const k of cleared) delete server[k];

  const client = failing(rules);
  const lower = (s: string) => s.toLowerCase();
  const isTouched = (name: string) => {
    if (touched.has(name)) return true;
    const low = lower(name);
    for (const t of touched) if (lower(t) === low) return true;
    return false;
  };
  const error = (name: string) =>
    (submitted || isTouched(name) ? client[name] : undefined) ?? serverErrorFor(server, name);

  const items: ErrorItem[] = [];
  if (submitted) for (const [name, message] of Object.entries(client)) items.push({ name, message });
  for (const [name, message] of Object.entries(server)) {
    if (items.some((i) => i.name && lower(i.name) === lower(name))) continue;
    items.push(name === '__form' ? { message } : { name, message });
  }

  const touch = (name: string) =>
    setTouched((s) => {
      if (s.has(name)) return s;
      const n = new Set(s);
      n.add(name);
      return n;
    });

  return {
    error,
    touch,
    items,
    validate: (o) => {
      setSubmitted(true);
      setCleared(new Set(Object.keys(problemFieldErrors(serverError))));
      const ok = Object.keys(failing(o ?? rules)).length === 0;
      if (!ok) setFocusTick((t) => t + 1);
      return ok;
    },
    reset: () => {
      setTouched(new Set());
      setSubmitted(false);
    },
    formProps: {
      onBlur: (e) => {
        const name = fieldNameOf(e.target as Element);
        if (!name) return;
        const field = (e.target as Element).closest('[data-field-name]');
        // Moving within the same field (e.g. a combobox and its list) is not leaving it.
        if (field && e.relatedTarget instanceof Node && field.contains(e.relatedTarget)) return;
        touch(name);
      },
      onInput: (e) => {
        const name = fieldNameOf(e.target as Element);
        if (!name || !serverErrorFor(server, name)) return;
        setCleared((s) => new Set([...s, ...Object.keys(server).filter((k) => lower(k) === lower(name))]));
      },
    },
    summary: { items, focusKey: focusTick },
  };
}

export interface FormErrorSummaryProps {
  items: ErrorItem[];
  /** Changes when the summary should take focus (each failed save). */
  focusKey: number;
}

/**
 * "2 things need fixing" with a link per problem; takes focus on each failed save, and each link
 * moves focus to its field. Messages for fields not on screen are listed as plain text.
 */
export function FormErrorSummary({ items, focusKey }: FormErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [linkable, setLinkable] = useState<ReadonlySet<string>>(() => new Set());
  const names = items.map((i) => i.name ?? '').join('|');
  useLayoutEffect(() => {
    const root = ref.current?.closest('form') ?? ref.current?.closest('dialog') ?? document;
    const next = new Set(items.filter((i) => i.name && findField(root, i.name)).map((i) => i.name!));
    setLinkable((s) => (s.size === next.size && [...next].every((n) => s.has(n)) ? s : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recheck when the listed fields change
  }, [names]);
  useEffect(() => {
    if (focusKey && items.length) {
      // Clear of the sticky top bar (scroll-margin), then focus without a second jump.
      ref.current?.scrollIntoView?.({ block: 'start' });
      ref.current?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus only on a new failed save
  }, [focusKey]);
  if (!items.length) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby={titleId}
      data-error-summary=""
      className="scroll-mt-24 rounded-xl border border-danger/40 bg-danger-subtle/50 px-4 py-3 outline-none focus-visible:ring-4 focus-visible:ring-danger/20 md:col-span-2"
    >
      <p id={titleId} className="flex items-center gap-2 text-body-s font-semibold text-danger">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
        {fixCountTitle(items.length)}
      </p>
      <ul className="mt-1.5 space-y-1 pl-6 text-body-s">
        {items.map((it, i) => (
          <li key={`${it.name ?? ''}-${i}`} className="list-disc text-danger marker:text-danger">
            {it.name && linkable.has(it.name) ? (
              <a
                href={`#${it.name}`}
                className="font-medium text-danger underline underline-offset-2 hover:no-underline"
                onClick={(e) => {
                  e.preventDefault();
                  const root = ref.current?.closest('form') ?? ref.current?.closest('dialog') ?? document;
                  focusField(root, it.name!);
                }}
              >
                {it.message}
              </a>
            ) : (
              <span className="text-fg">{it.message}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** True once `value` differs from what it was on the first render (unsaved changes). */
export function useDirty(value: unknown): boolean {
  const snap = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'function' ? undefined : x));
  const [initial] = useState(() => snap(value));
  return snap(value) !== initial;
}
