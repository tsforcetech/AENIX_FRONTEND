import type { SessionPrincipal } from '@/shared/auth/session';
import { hasPermission } from '@/shared/permissions/permissions';
import generated from './operation-permissions.json';

/**
 * R3-PERM (handoff C1): the backend's published per-operation permissions (`x-permission` in AENIX
 * `contracts/openapi/openapi-v1.json`, backend 38d52f3). Regenerate with
 * `node scripts/gen-operation-permissions.mjs <openapi.json>` — never edit the JSON by hand.
 *
 * UX only. The backend is the only authorization authority (scope, explicit deny, document state and
 * approval are checked there); a `canCall` of true never means the call will succeed.
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ConditionalRule {
  /** Contract text, e.g. `rateType == 'Buying'`. */
  when: string;
  required: readonly string[];
  anyOf: readonly string[];
}

export interface OperationPermission {
  authMode: string;
  /** Every code is needed (ALL). */
  required: readonly string[];
  /** At least one code is needed when the list is not empty (ANY). */
  anyOf: readonly string[];
  /** Payload-dependent branches (`conditionalRules`); empty for most operations. */
  rules: readonly ConditionalRule[];
}

type Entry = [string, string[], string[]] | [string, string[], string[], ConditionalRule[]];
const OPS = generated.operations as unknown as Record<string, Entry>;

/** Every permission code the contract names in any `x-permission`. */
export const CONTRACT_PERMISSION_CODES: ReadonlySet<string> = new Set(generated.codes);

export const CONTRACT_OPERATION_COUNT = generated.source.operations;

/** Exact contract operation (path template as published, e.g. `/api/v1/pricing/rate-lookup`). */
export function operationPermission(method: HttpMethod, path: string): OperationPermission | undefined {
  const e = OPS[`${method} ${path}`];
  if (!e) return undefined;
  return { authMode: e[0], required: e[1], anyOf: e[2], rules: e[3] ?? [] };
}

/** ALL of `required` and, when `anyOf` is not empty, ANY of `anyOf`. Wildcards follow `hasPermission`. */
export function satisfies(
  principal: SessionPrincipal | undefined,
  gate: { required: readonly string[]; anyOf: readonly string[] },
): boolean {
  if (!principal) return false;
  return (
    gate.required.every((c) => hasPermission(principal, c)) &&
    (gate.anyOf.length === 0 || gate.anyOf.some((c) => hasPermission(principal, c)))
  );
}

/**
 * Whether the signed-in user may try this operation. Unknown operations and anonymous principals are denied.
 * An operation with empty `required` and `anyOf` still needs a signed-in principal — authenticated-only is
 * never anonymous. Portal-only operations need the matching actor; staff operations are internal only.
 */
export function canCall(principal: SessionPrincipal | undefined, method: HttpMethod, path: string): boolean {
  const op = operationPermission(method, path);
  if (!principal || !op) return false;
  if (op.authMode === 'PortalCustomer' && principal.actorType !== 'customer') return false;
  if (op.authMode === 'PortalVendor' && principal.actorType !== 'vendor') return false;
  return satisfies(principal, op);
}

/** The conditional branch of an operation whose `when` mentions `value` (case-insensitive), if any. */
export function conditionalRule(
  method: HttpMethod,
  path: string,
  value: string,
): ConditionalRule | undefined {
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  // Only the value side of `field == 'Value'` / `field in [A, B]` is compared, never the field name.
  return operationPermission(method, path)?.rules.find((r) =>
    r.when
      .split(/==|\bin\b/i)
      .slice(1)
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .includes(v),
  );
}

/** `canCall` plus the branch picked by `value` (e.g. rateType). An unknown branch value is denied. */
export function canCallBranch(
  principal: SessionPrincipal | undefined,
  method: HttpMethod,
  path: string,
  value: string,
): boolean {
  if (!canCall(principal, method, path)) return false;
  const rule = conditionalRule(method, path, value);
  return !!rule && satisfies(principal, rule);
}

/** A screen/menu gate as the navigation code stores it: one code, or any of several. */
export interface UiGate {
  permission?: string;
  anyPermission?: readonly string[];
}

/**
 * The gate a screen should have when it opens with these operations (`METHOD /path`): the union of each
 * operation's single required code or its `anyOf` (a user who can call any of them can use the screen).
 * Returns a reason string when the contract needs something a UiGate cannot express (ALL of several codes).
 * An authenticated-only operation gives an empty gate (any signed-in user).
 */
export function expectedGate(apis: readonly string[]): UiGate | string {
  const codes = new Set<string>();
  for (const api of apis) {
    const [method, path] = api.split(' ') as [HttpMethod, string];
    const op = operationPermission(method, path);
    if (!op) return `${api} is not in the contract`;
    if (op.required.length > 1) return `${api} needs ALL of ${op.required.join(' + ')}`;
    if (op.required.length === 1 && op.anyOf.length)
      return `${api} needs ${op.required[0]} AND one of ${op.anyOf.join(', ')}`;
    if (op.required.length === 0 && op.anyOf.length === 0) return {};
    for (const c of op.required.length ? op.required : op.anyOf) codes.add(c);
  }
  const list = [...codes].sort();
  return list.length === 1 ? { permission: list[0] } : { anyPermission: list };
}

/** '' when `gate` matches the operations' x-permission, otherwise what is wrong (for tests and the audit). */
export function gateMismatch(gate: UiGate, apis: readonly string[]): string {
  const want = expectedGate(apis);
  if (typeof want === 'string') return want;
  if (gate.permission && gate.anyPermission?.length)
    return 'has both permission (ALL) and anyPermission (ANY)';
  const have = (gate.permission ? [gate.permission] : [...(gate.anyPermission ?? [])]).sort();
  const need = want.permission ? [want.permission] : [...(want.anyPermission ?? [])];
  if (have.join() === need.join()) return '';
  const show = (l: readonly string[]) =>
    l.length ? (l.length === 1 ? l[0] : `any of [${l.join(', ')}]`) : 'no code';
  return `gates on ${show(have)}; contract (${apis.join(' | ')}) needs ${show(need)}`;
}
