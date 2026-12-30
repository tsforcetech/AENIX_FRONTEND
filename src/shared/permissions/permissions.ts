import type { SessionPrincipal } from '@/shared/auth/session';

/**
 * UX-ONLY permission helpers. Hiding or disabling a control is NOT a security control:
 * Aenix.Api enforces permission + data scope + document state + approval on every call.
 * Codes follow `module.resource.action`; the authoritative list is SEC-001 (pending).
 */
export type PermissionCode = `${string}.${string}.${string}`;

export function hasPermission(
  principal: SessionPrincipal | undefined,
  code: PermissionCode | string,
): boolean {
  if (!principal) return false;
  return principal.permissions.some(
    (p) => p === '*' || p === code || (p.endsWith('.*') && code.startsWith(p.slice(0, -1))),
  );
}

/** A navigation gate: one code (`permission`) and/or any of several (`anyPermission`). UX only. */
export interface NavGate {
  permission?: string;
  anyPermission?: readonly string[];
}

/** Whether `can` satisfies a navigation gate. An empty gate is open to any signed-in user. */
export function gateAllows(gate: NavGate, can: (code: string) => boolean): boolean {
  return (!gate.permission || can(gate.permission)) && (!gate.anyPermission || gate.anyPermission.some(can));
}
