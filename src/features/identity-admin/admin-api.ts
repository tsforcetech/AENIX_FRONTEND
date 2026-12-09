import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/http';
import type { LookupSpec } from '@/features/master-data/registry';
import { useOpsWrite } from '@/features/ops-shared/ops-ui';

/**
 * Identity administration (M076 users, M077 roles & permissions) — FE-INT-02-C.
 * Source (backend 6b001de): backend/src/Aenix.Modules/Identity/
 *   Endpoints/IdentityEndpoints.cs (L674–L2345), Application/IdentityDtos.cs,
 *   Infrastructure/PrivilegeAuthorizationService.cs, PartyBindingService.cs,
 *   InternalResourceAssignmentService.cs, BoundGrantService.cs, Domain/ResourceAuthorizationContracts.cs.
 * The server is the only authority: high-risk roles and permissions need independent approval,
 * nobody may change their own scopes or approve their own request. The UI only explains this.
 */
export const ID = '/api/v1/identity';
export const userPath = (id: string, sub = '') => `${ID}/users/${encodeURIComponent(id)}${sub}`;
export const rolePath = (id: string, sub = '') => `${ID}/roles/${encodeURIComponent(id)}${sub}`;

/** PagedResult<T> (IdentityDtos.cs). */
export interface IdPaged<T> {
  totalCount: number;
  page: number;
  pageSize: number;
  items: T[];
}

/** UserDto. */
export interface AdminUser {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  userCategory: string;
  isActive: boolean;
  twoFactorEnabled: boolean;
  roles: string[];
}

/** RoleDto. */
export interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
}

/** PermissionDto. */
export interface Permission {
  id: string;
  code: string;
  module: string;
  resource: string;
  action: string;
  description: string;
  isHighRisk: boolean;
}

/** AenixUserScope (IdentityModels.cs L52). */
export interface UserScope {
  id?: string;
  scopeType: string;
  scopeValue: string;
  isAllowed: boolean;
  assignedAtUtc?: string;
  assignedBy?: string;
}

export interface PrivilegeRequest {
  id: string;
  requesterUserId: string;
  requesterUserName: string;
  targetUserId: string;
  targetUserName: string;
  roleId: string | null;
  roleName: string | null;
  permissionCode: string | null;
  scopeType: string | null;
  scopeValue: string | null;
  requestType: string;
  status: string;
  requestedAtUtc: string;
  reviewedByUserId?: string | null;
  reviewedAtUtc: string | null;
  reviewNotes: string | null;
}

export interface PartyBinding {
  id: string;
  userId: string;
  userName: string;
  partyType: string;
  partyId: string;
  isActive: boolean;
  boundAtUtc: string;
  boundBy: string;
  revokedAtUtc: string | null;
  revokeReason: string | null;
}

export interface ResourceAssignment {
  id: string;
  resourceType: string;
  resourceId: string;
  isActive: boolean;
  assignedAtUtc: string;
  assignedBy: string;
  revokedAtUtc: string | null;
  revokeReason: string | null;
}

export interface BoundGrant {
  id: string;
  roleName: string | null;
  permissionCode: string;
  scopeType: string;
  scopeValue: string;
  isAllowed: boolean;
  isActive: boolean;
  grantedAtUtc: string;
  grantedBy: string;
  revokedAtUtc: string | null;
  revokeReason: string | null;
}

/** AenixUser.UserCategory (IdentityModels.cs L23). */
export const USER_CATEGORIES = ['Internal', 'CustomerPortal', 'VendorPortal'] as const;
/** ResourceScopeTypes (ResourceAuthorizationContracts.cs L7–L14). */
export const SCOPE_TYPES = [
  'Company',
  'Branch',
  'Warehouse',
  'Customer',
  'Vendor',
  'Job',
  'OwnRecord',
  'Global',
];
/** The only company scope value bound grants accept (BoundGrantService.cs L109–L116, handoff v1.6 §2). */
export const COMPANY_SCOPE = 'DEFAULT';

/**
 * Security privileges always need independent approval: the ten identity codes in
 * PrivilegeAuthorizationService.HighRiskSecurityPermissionCodes, or any high-risk identity permission
 * (BoundGrantService.cs L132–L142). Other high-risk (operational) permissions may be granted directly by
 * a delegating administrator; the server decides.
 */
const SECURITY_CODES = new Set([
  'identity.roles.manage',
  'identity.approvals.manage',
  'identity.users.manage',
  'identity.audit.view',
  'identity.scopes.manage',
  'identity.grants.manage',
  'identity.assignments.manage',
  'identity.parties.bind',
  'identity.privilege.delegate',
  'identity.privilege.approve',
]);
export const needsIndependentApproval = (p: Pick<Permission, 'code' | 'module' | 'isHighRisk'>) =>
  SECURITY_CODES.has(p.code.toLowerCase()) || (p.isHighRisk && p.module.toLowerCase() === 'identity');

/** Resource assignments refuse Company (InternalResourceAssignmentService.cs L97). */
export const ASSIGNABLE_TYPES = ['Branch', 'Warehouse', 'Customer', 'Vendor', 'Job'];
/** PartyTypes (ResourceAuthorizationContracts.cs L27–L28). */
export const PARTY_TYPES = ['Customer', 'Vendor'] as const;

/** Lookup for a resource id by scope type; Job and the rest are typed by hand. */
export const RESOURCE_LOOKUP: Record<string, LookupSpec> = {
  Branch: { resource: 'branches', value: 'id' },
  Warehouse: { resource: 'warehouses', value: 'id' },
  Customer: { resource: 'customers', value: 'id' },
  Vendor: { resource: 'vendors', value: 'id' },
};

export const categoryLabel = (c: string) =>
  ({ Internal: 'Staff', CustomerPortal: 'Customer portal', VendorPortal: 'Vendor portal', System: 'System' })[
    c
  ] ?? c;

export const adminKey = ['identity-admin'] as const;

export function useIdGet<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: [...adminKey, path],
    enabled,
    retry: false,
    queryFn: ({ signal }) => api.get<T>(path, { signal }),
  });
}

export function useUsers(q: { search: string; category: string; page: number; pageSize: number }) {
  const p = new URLSearchParams({ page: String(q.page), pageSize: String(q.pageSize) });
  if (q.search.trim()) p.set('search', q.search.trim());
  if (q.category !== 'All') p.set('category', q.category);
  return useQuery<IdPaged<AdminUser>>({
    queryKey: [...adminKey, 'users', q],
    placeholderData: (prev) => prev,
    queryFn: ({ signal }) => api.get<IdPaged<AdminUser>>(`${ID}/users?${p.toString()}`, { signal }),
  });
}

export const useAdminWrite = () => useOpsWrite(adminKey);
