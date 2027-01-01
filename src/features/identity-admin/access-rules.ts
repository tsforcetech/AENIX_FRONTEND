import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';

/**
 * DEC30-ADM (backend 1121f58, BACKEND-ADMIN-SIMPLIFICATION-002 + R1/R2): authorized administrators save
 * roles, role permissions and grants directly. The server decides; the screens never gate by role name or
 * by isHighRisk. Independent approval (POST /identity/privilege-requests) is offered only after the server
 * refuses with one of the three HighRisk*RequiresApproval codes. Bodies are `{ error, code }`
 * (IdentityEndpoints.cs, BoundGrantService.cs, PrivilegeAuthorizationService.cs).
 */
export const APPROVAL_FALLBACK_CODES = [
  'HighRiskRoleRequiresApproval',
  'HighRiskGrantRequiresApproval',
  'HighRiskPermissionRequiresApproval',
] as const;

/** Plain-language text per server code. The server's own text is shown underneath. */
export const ACCESS_MESSAGES: Record<string, string> = {
  HighRiskRoleRequiresApproval:
    'Your account can’t give this high-risk role directly (it has no delegation authority). You can ask for independent approval instead.',
  HighRiskGrantRequiresApproval:
    'Your account can’t give this security permission directly (it has no delegation authority). You can ask for independent approval instead.',
  HighRiskPermissionRequiresApproval:
    'Your account can’t add this security permission to a role directly (it has no delegation authority). An administrator with delegation authority must save it.',
  SelfEscalationForbidden: 'You can’t change your own access. Another administrator must do it.',
  ScopeDelegationExceeded:
    'This goes beyond what you can give. You can only pass on access you hold yourself, within your own scope; system-wide roles and authorities need a system administrator.',
  DelegationAuthorityRequired:
    'Giving this access needs delegation authority (identity.privilege.delegate), which your account does not have.',
  CrossCompanyScopeDenied:
    'Access to another company can’t be given here. Only this company (DEFAULT) is allowed.',
  IncompatibleUserCategory:
    'This account can’t receive these roles or permissions: it is an external portal account or a protected system account.',
  UnauthorizedGrantor: 'Your account is not allowed to make this change.',
  BoundGrantNotFound: 'This permission grant no longer exists. The list has been refreshed.',
  BoundGrantAlreadyRevoked: 'This permission grant was already revoked. The list has been refreshed.',
  RoleNotFound: 'One of these roles no longer exists. Reload the page and choose again.',
  InvalidPermissionCode:
    'One of these permissions is not known to the server. Reload the page and try again.',
};

export interface AccessRefusal {
  code?: string;
  /** Plain-language message. */
  message: string;
  /** The server's own explanation, when it sent one and it adds something. */
  detail?: string;
  /** True only for a 403 with a HighRisk*RequiresApproval code. */
  offerApproval: boolean;
}

export function describeAccessError(error: unknown): AccessRefusal {
  if (!isProblemDetailsError(error)) return { message: userMessageFor(error), offerApproval: false };
  const { code, detail, explained } = error.problem;
  const known = code && error.status < 500 ? ACCESS_MESSAGES[code] : undefined;
  if (!known) return { code, message: userMessageFor(error), offerApproval: false };
  const serverText = explained ? detail : undefined;
  return {
    code,
    message: known,
    detail: serverText && serverText !== known ? serverText : undefined,
    offerApproval:
      error.status === 403 && (APPROVAL_FALLBACK_CODES as readonly string[]).includes(code ?? ''),
  };
}

/** Shown after every successful access save (the server rotates the target's security stamp). */
export const SESSIONS_ENDED =
  'This user’s sessions were ended; they must sign in again to get the new access.';

export const offersApproval = (error: unknown) => describeAccessError(error).offerApproval;

/** AenixUser.UserCategory values that are never ordinary staff (PrivilegeAuthorizationService.cs). */
const EXTERNAL = ['customerportal', 'vendorportal', 'external'];
export const isExternalCategory = (c: string) => EXTERNAL.includes(c.toLowerCase());
/** Protected non-interactive identity: roles can never be changed interactively (ADM002-R03). */
export const isProtectedSystemIdentity = (u: { userCategory: string }) =>
  u.userCategory.toLowerCase() === 'system';

/**
 * The complete role list for PUT /users/{id}/roles (AssignRolesRequest.roleNames): trimmed, no blanks,
 * no case-insensitive duplicates, first spelling kept. [] removes every role from an ordinary user.
 */
export function buildRoleNames(picked: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of picked) {
    const name = raw.trim();
    const key = name.toUpperCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/**
 * The AssignRolesRequest body, or undefined when it must not be sent: a protected System identity never
 * gets a role list (not even []), and nothing is sent when nothing changed.
 */
export function roleSaveBody(
  user: { userCategory: string; roles: readonly string[] },
  picked: readonly string[],
): { roleNames: string[] } | undefined {
  if (isProtectedSystemIdentity(user)) return undefined;
  const roleNames = buildRoleNames(picked);
  const before = buildRoleNames(user.roles);
  const same =
    roleNames.length === before.length &&
    roleNames.every((r) => before.some((b) => b.toUpperCase() === r.toUpperCase()));
  return same ? undefined : { roleNames };
}

/** Roles in `after` that were not in `before` (case-insensitive). */
export const addedRoles = (before: readonly string[], after: readonly string[]) =>
  buildRoleNames(after).filter((r) => !before.some((b) => b.toUpperCase() === r.toUpperCase()));

/**
 * Which of the newly added roles the server refused, for the approval request: the role it names
 * (“Role 'X' …”) if that is one of them, otherwise every added role (the user picks).
 */
export function refusedRoles(added: readonly string[], detail: string | undefined): string[] {
  const named = detail?.match(/role '([^']+)'/i)?.[1];
  const hit = named ? added.find((r) => r.toUpperCase() === named.toUpperCase()) : undefined;
  return hit ? [hit] : [...added];
}

/**
 * The complete permission list for PUT /roles/{id}/permissions (UpdateRolePermissionsRequest): codes the
 * role already had keep their place (even codes the catalogue filter hides), then newly ticked codes;
 * unticked codes are left out. No duplicates.
 */
export function buildRolePermissionCodes(held: readonly string[], picked: readonly string[]): string[] {
  const want = new Set(picked);
  const out = held.filter((c, i) => want.has(c) && held.indexOf(c) === i);
  for (const c of picked) if (!out.includes(c)) out.push(c);
  return out;
}
