/**
 * Test harness only (DEC30-ADM): the direct-save authorization rules of backend 1121f58
 * (BACKEND-ADMIN-SIMPLIFICATION-002 + R1/R2) used by the identity mock in mock-api.ts. Mirrors
 * PrivilegeAuthorizationService.ValidateDirectRoleListAsync, ValidateRolePermissionAssignmentAsync and
 * BoundGrantService (create / revoke). Bodies are `{ error, code }` like IdentityEndpoints.cs.
 *
 * Simplification (kept from the earlier mock so older specs still run): ordinary roles and operational
 * (non-identity) grants are accepted without identity.privilege.delegate; the real server answers
 * DelegationAuthorityRequired there.
 */
type Rec = Record<string, unknown>;
export interface Refusal {
  status: number;
  body: { error: string; code: string };
}

const refuse = (status: number, code: string, error: string): Refusal => ({
  status,
  body: { error, code },
});

const SYSTEM_WIDE = ['identity.approvals.manage', 'identity.privilege.delegate'];
const EXTERNAL = ['customerportal', 'vendorportal', 'external'];
const NAMED_HIGH_RISK = ['system administrator', 'management', 'finance approver'];

export interface Actor {
  id: string;
  permissions: string[];
  roles: string[];
}

const can = (a: Actor, p: string) => a.permissions.includes(p);
const systemAdmin = (a: Actor) =>
  can(a, 'identity.privilege.delegate') && can(a, 'identity.approvals.manage');
const category = (u: Rec | undefined) => String(u?.userCategory ?? 'Internal').toLowerCase();

/** PUT /users/{id}/roles, POST /users and /users/invite with `roles` (self only matters for PUT). */
export function checkRoleList(
  actor: Actor,
  target: Rec | undefined,
  names: string[] | null | undefined,
  roles: Rec[],
): Refusal | undefined {
  if (target && target.id === actor.id)
    return refuse(403, 'SelfEscalationForbidden', 'Users cannot modify their own role assignments.');
  if (category(target) === 'system')
    return refuse(
      403,
      'IncompatibleUserCategory',
      'Protected system and non-interactive identities cannot be modified via interactive role assignment.',
    );
  const list = (names ?? []).map((n) => n.trim()).filter(Boolean);
  for (const name of list) {
    const role = roles.find((r) => String(r.name).toLowerCase() === name.toLowerCase());
    if (!role) return refuse(400, 'RoleNotFound', `Role '${name}' does not exist.`);
    const codes = (role.codes as string[] | undefined) ?? [];
    const highRisk = role.highRisk === true || NAMED_HIGH_RISK.includes(name.toLowerCase());
    if (EXTERNAL.includes(category(target)) && highRisk)
      return refuse(
        403,
        'IncompatibleUserCategory',
        `External user category '${String(target?.userCategory)}' cannot be assigned internal role '${name}'.`,
      );
    if (!can(actor, 'identity.privilege.delegate')) {
      if (highRisk)
        return refuse(
          403,
          'HighRiskRoleRequiresApproval',
          `Role '${name}' contains high-risk privileges and cannot be assigned directly without delegation authority or independent approval.`,
        );
      continue;
    }
    const systemWide =
      name.toLowerCase() === 'system administrator' || codes.some((c) => SYSTEM_WIDE.includes(c));
    if (systemWide && !systemAdmin(actor))
      return refuse(
        403,
        'ScopeDelegationExceeded',
        `Caller lacks system-level administrative authority to directly assign role '${name}'.`,
      );
    if (!systemAdmin(actor) && codes.some((c) => !can(actor, c)))
      return refuse(
        403,
        'ScopeDelegationExceeded',
        `Caller does not hold all permissions required to directly assign role '${name}'.`,
      );
  }
  return undefined;
}

/** PUT /roles/{id}/permissions. */
export function checkRolePermissions(
  actor: Actor,
  role: Rec,
  next: string[],
  perms: Rec[],
): Refusal | undefined {
  const before = (role.codes as string[] | undefined) ?? [];
  const added = next.filter((c) => !before.includes(c));
  const unknown = next.filter((c) => !perms.some((p) => p.code === c));
  if (unknown.length)
    return refuse(400, 'InvalidPermissionCode', `Unknown permission code(s): ${unknown.join(', ')}.`);
  if (actor.roles.includes(String(role.name)) && added.some((c) => !can(actor, c)))
    return refuse(
      403,
      'SelfEscalationForbidden',
      'Cannot add permissions you do not hold to a role already held by caller.',
    );
  const security = added.filter((c) => c.startsWith('identity.'));
  if (security.length && !can(actor, 'identity.privilege.delegate'))
    return refuse(
      403,
      'HighRiskPermissionRequiresApproval',
      'Granting high-risk security permissions to a role requires delegation authority or explicit privilege approval.',
    );
  if (!systemAdmin(actor) && added.some((c) => SYSTEM_WIDE.includes(c)))
    return refuse(
      403,
      'ScopeDelegationExceeded',
      'Company administrator cannot assign system-wide privilege authorities to a role.',
    );
  return undefined;
}

/** One bound grant item (POST /users/{id}/bound-grants and each batch item). */
export function checkGrant(actor: Actor, target: Rec, item: Rec): Refusal | undefined {
  if (target.id === actor.id)
    return refuse(403, 'SelfEscalationForbidden', 'Users cannot create bound grants for themselves.');
  if (category(target) === 'system' || EXTERNAL.includes(category(target)))
    return refuse(
      403,
      'IncompatibleUserCategory',
      `Users of category '${String(target.userCategory)}' cannot acquire internal administrative privileges.`,
    );
  if (item.scopeType === 'Company' && item.scopeValue !== 'DEFAULT')
    return refuse(403, 'CrossCompanyScopeDenied', 'Cross-company access is strictly prohibited.');
  const code = String(item.permissionCode);
  if (code.startsWith('identity.') && item.isAllowed !== false) {
    if (!can(actor, 'identity.privilege.delegate'))
      return refuse(
        403,
        'HighRiskGrantRequiresApproval',
        `Granting high-risk security privilege '${code}' requires independent privilege approval.`,
      );
    if (!systemAdmin(actor))
      return refuse(
        403,
        'ScopeDelegationExceeded',
        `Caller cannot delegate '${code}' beyond their own authority.`,
      );
  }
  return undefined;
}

/** POST /bound-grants/{id}/revoke (R2). */
export function checkRevoke(
  actor: Actor,
  grant: Rec | undefined,
  target: Rec | undefined,
): Refusal | undefined {
  if (!grant) return refuse(404, 'BoundGrantNotFound', 'Bound grant not found.');
  if (grant.isActive === false)
    return refuse(409, 'BoundGrantAlreadyRevoked', 'Bound grant is already revoked.');
  if (grant.isAllowed === false) {
    if (grant.userId === actor.id)
      return refuse(
        403,
        'SelfEscalationForbidden',
        'Users cannot revoke their own explicit permission denies.',
      );
    if (category(target) === 'system')
      return refuse(
        403,
        'IncompatibleUserCategory',
        'Protected system and non-interactive identities cannot be modified via interactive bound grants.',
      );
    if (!can(actor, 'identity.privilege.delegate'))
      return refuse(
        403,
        'DelegationAuthorityRequired',
        "Removing an explicit deny requires privilege delegation authority ('identity.privilege.delegate').",
      );
  }
  return undefined;
}
