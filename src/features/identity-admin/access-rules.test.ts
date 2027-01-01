import { NetworkError, ProblemDetailsError, toProblemDetails } from '@/shared/api/problem-details';
import {
  ACCESS_MESSAGES,
  addedRoles,
  buildRoleNames,
  buildRolePermissionCodes,
  describeAccessError,
  isExternalCategory,
  isProtectedSystemIdentity,
  offersApproval,
  refusedRoles,
  roleSaveBody,
} from './access-rules';

/** The identity endpoints answer `{ error, code }` (IdentityEndpoints.cs, backend 1121f58). */
const refusal = (status: number, code: string, error = `server says ${code}`) =>
  new ProblemDetailsError(toProblemDetails(status, { error, code }));

describe('describeAccessError: server code → plain message and approval offer', () => {
  it.each([
    'HighRiskRoleRequiresApproval',
    'HighRiskGrantRequiresApproval',
    'HighRiskPermissionRequiresApproval',
  ])('offers approval only for 403 %s, keeping the server text', (code) => {
    const r = describeAccessError(refusal(403, code));
    expect(r).toEqual({
      code,
      message: ACCESS_MESSAGES[code],
      detail: `server says ${code}`,
      offerApproval: true,
    });
  });

  it.each([
    ['SelfEscalationForbidden', 403, 'You can’t change your own access'],
    ['ScopeDelegationExceeded', 403, 'beyond what you can give'],
    ['DelegationAuthorityRequired', 403, 'identity.privilege.delegate'],
    ['CrossCompanyScopeDenied', 403, 'another company'],
    ['IncompatibleUserCategory', 403, 'protected system account'],
    ['BoundGrantNotFound', 404, 'no longer exists'],
    ['BoundGrantAlreadyRevoked', 409, 'already revoked'],
  ])('explains %s without an approval offer', (code, status, text) => {
    const r = describeAccessError(refusal(status, code));
    expect(r.message).toContain(text);
    expect(r.detail).toBe(`server says ${code}`);
    expect(r.offerApproval).toBe(false);
    expect(offersApproval(refusal(status, code))).toBe(false);
  });

  it('does not offer approval for a HighRisk code on anything but 403', () => {
    expect(offersApproval(refusal(400, 'HighRiskRoleRequiresApproval'))).toBe(false);
  });

  it('falls back to the shared messages for unknown codes, plain 403s, 5xx and network errors', () => {
    expect(describeAccessError(refusal(400, 'RoleNotFound')).message).toContain('no longer exists');
    expect(describeAccessError(new ProblemDetailsError({ status: 403 }))).toEqual({
      code: undefined,
      message: 'You do not have permission to perform this action.',
      offerApproval: false,
    });
    expect(
      describeAccessError(new ProblemDetailsError({ status: 500, code: 'SelfEscalationForbidden' })).message,
    ).toBe('Something went wrong. Please try again.');
    expect(describeAccessError(new NetworkError()).offerApproval).toBe(false);
  });

  it('never shows unexplained (problem-details) detail text next to a known code', () => {
    const e = new ProblemDetailsError({ status: 403, code: 'ScopeDelegationExceeded', detail: 'at X.Y()' });
    expect(describeAccessError(e).detail).toBeUndefined();
  });
});

describe('role list builders', () => {
  it('builds a complete, trimmed, de-duplicated role list; [] is allowed', () => {
    expect(buildRoleNames([' Dispatcher ', 'dispatcher', '', 'System Administrator'])).toEqual([
      'Dispatcher',
      'System Administrator',
    ]);
    expect(buildRoleNames([])).toEqual([]);
  });

  it('sends the whole list, [] for an ordinary user, nothing when unchanged or for a protected System identity', () => {
    const staff = { userCategory: 'Internal', roles: ['Dispatcher'] };
    expect(roleSaveBody(staff, ['Dispatcher', 'System Administrator'])).toEqual({
      roleNames: ['Dispatcher', 'System Administrator'],
    });
    expect(roleSaveBody(staff, [])).toEqual({ roleNames: [] });
    expect(roleSaveBody(staff, ['dispatcher'])).toBeUndefined();
    const system = { userCategory: 'System', roles: ['Service'] };
    expect(roleSaveBody(system, [])).toBeUndefined();
    expect(roleSaveBody(system, ['Service', 'Dispatcher'])).toBeUndefined();
  });

  it('finds the refused role for the approval request', () => {
    const added = addedRoles(['Dispatcher'], ['Dispatcher', 'Finance Approver', 'Management']);
    expect(added).toEqual(['Finance Approver', 'Management']);
    expect(refusedRoles(added, "Role 'Management' contains high-risk privileges")).toEqual(['Management']);
    expect(refusedRoles(added, 'no role named')).toEqual(['Finance Approver', 'Management']);
  });

  it('knows external and protected categories', () => {
    expect(isExternalCategory('CustomerPortal')).toBe(true);
    expect(isExternalCategory('External')).toBe(true);
    expect(isExternalCategory('Internal')).toBe(false);
    expect(isProtectedSystemIdentity({ userCategory: 'System' })).toBe(true);
    expect(isProtectedSystemIdentity({ userCategory: 'Internal' })).toBe(false);
  });
});

describe('role permission list builder', () => {
  it('keeps unchanged codes in place, drops unticked, appends new (high-risk included), no duplicates', () => {
    const held = ['a.view', 'b.manage', 'hidden.by.filter', 'a.view'];
    const picked = ['hidden.by.filter', 'a.view', 'finance.variance.resolve', 'finance.variance.resolve'];
    expect(buildRolePermissionCodes(held, picked)).toEqual([
      'a.view',
      'hidden.by.filter',
      'finance.variance.resolve',
    ]);
    expect(buildRolePermissionCodes(held, [])).toEqual([]);
  });
});
