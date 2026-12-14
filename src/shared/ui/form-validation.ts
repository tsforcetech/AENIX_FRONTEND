import { isProblemDetailsError } from '@/shared/api/problem-details';

/**
 * UX-008-A form validation helpers (pure, no React):
 * - field rules are plain `{ name: message | falsy }` maps built by each form from its own existing checks;
 * - server field errors (ASP.NET ValidationProblemDetails `errors`) are normalised onto the same names;
 * - names are dotted paths: `customerId`, `lines.0.quantity`. In the DOM a field carries
 *   `data-field-name` and a group (a line of a grid, a line card) carries `data-field-scope`, so
 *   `lines.0.quantity` is the field `quantity` inside the scope `lines.0`.
 */

export type Rules = Record<string, string | false | null | undefined>;

export interface ErrorItem {
  /** Dotted field path the message belongs to (focus target); absent for form-level messages. */
  name?: string;
  message: string;
}

/** Only the rules that currently fail. */
export function failing(rules: Rules): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rules)) if (v) out[k] = v;
  return out;
}

/**
 * "$.Lines[0].UnitSellingPrice" → "lines.0.unitSellingPrice"; "CustomerId" → "customerId".
 * Every segment gets a lower-case first letter so server names meet the form's camelCase names.
 */
export function normaliseFieldPath(key: string): string {
  return key
    .trim()
    .replace(/^\$\.?/, '')
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean)
    .map((s) => (/^\d+$/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)))
    .join('.');
}

/** Field errors a ProblemDetails response carries, keyed by normalised path (first message each). */
export function problemFieldErrors(error: unknown): Record<string, string> {
  if (!isProblemDetailsError(error) || !error.problem.errors) return {};
  const out: Record<string, string> = {};
  for (const [k, msgs] of Object.entries(error.problem.errors)) {
    const msg = msgs.find((m) => m.trim());
    if (!msg) continue;
    const name = normaliseFieldPath(k);
    // A body-level key ("" or "$") is a form-level message.
    out[name || '__form'] = msg;
  }
  return out;
}

/** Case-insensitive lookup of a server error for a field name. */
export function serverErrorFor(server: Record<string, string>, name: string): string | undefined {
  if (name in server) return server[name];
  const low = name.toLowerCase();
  const hit = Object.keys(server).find((k) => k.toLowerCase() === low);
  return hit ? server[hit] : undefined;
}

/** "1 thing needs fixing" / "3 things need fixing". */
export function fixCountTitle(n: number): string {
  return n === 1 ? '1 thing needs fixing' : `${n} things need fixing`;
}

/**
 * The full dotted name of the field an element belongs to: its `data-field-name`, prefixed by the
 * nearest enclosing `data-field-scope` (e.g. a grid row `lines.2` + `quantity` → `lines.2.quantity`).
 */
export function fieldNameOf(el: Element | null): string | undefined {
  const field = el?.closest('[data-field-name]');
  const name = field?.getAttribute('data-field-name');
  if (!field || !name) return undefined;
  const scope = field.parentElement?.closest('[data-field-scope]')?.getAttribute('data-field-scope');
  return scope ? `${scope}.${name}` : name;
}

const FOCUSABLE =
  'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const esc = (s: string) =>
  typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/"/g, '\\"');

/** The element that holds field `name` inside `root` (case-insensitive), or undefined. */
export function findField(root: ParentNode, name: string): Element | undefined {
  const low = name.toLowerCase();
  const all = Array.from(root.querySelectorAll('[data-field-name], [data-field-scope]'));
  const exact = all.find((el) => {
    const n = el.hasAttribute('data-field-name')
      ? fieldNameOf(el)
      : (el.getAttribute('data-field-scope') ?? undefined);
    return n?.toLowerCase() === low;
  });
  if (exact) return exact;
  // `lines.2.somethingNotShown` → the line itself.
  const dot = name.lastIndexOf('.');
  if (dot > 0) {
    const scope = name.slice(0, dot);
    return root.querySelector(`[data-field-scope="${esc(scope)}"]`) ?? undefined;
  }
  return undefined;
}

/** Focus the first control of field `name`; true when one was found. */
export function focusField(root: ParentNode, name: string): boolean {
  const el = findField(root, name);
  if (!el) return false;
  const target = (el.matches(FOCUSABLE) ? el : el.querySelector(FOCUSABLE)) as HTMLElement | null;
  if (!target) return false;
  target.scrollIntoView?.({ block: 'center' });
  target.focus({ preventScroll: true });
  return true;
}
