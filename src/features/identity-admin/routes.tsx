import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { PortalAccessPage, PrivilegeRequestsPage, SecurityAuditPage } from './AccessAdminPages';
import { RoleDetailPage, RolesPage } from './RolesPages';
import { UserDetailPage } from './UserDetailPage';
import { UsersPage } from './UsersPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live identity administration (M076, M077, SEC): users, roles, approvals, portal links, audit. */
export function identityAdminRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'admin/users', component: UsersPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'admin/users/$userId',
      component: UserDetailPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({ getParentRoute: () => parent, path: 'admin/roles', component: RolesPage }),
    createRoute({ getParentRoute: () => parent, path: 'admin/roles/$roleId', component: RoleDetailPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'admin/privilege-requests',
      component: PrivilegeRequestsPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'admin/portal-access', component: PortalAccessPage }),
    createRoute({ getParentRoute: () => parent, path: 'admin/security-audit', component: SecurityAuditPage }),
  ] as const;
}
