import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { SignInSecurityPage } from './SignInSecurityPage';

/** The signed-in user's own sign-in security (FE-INT-01-C). */
export function accountSecurityRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'account/security', component: SignInSecurityPage }),
  ];
}
