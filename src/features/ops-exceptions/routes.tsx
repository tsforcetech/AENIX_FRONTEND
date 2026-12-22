import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { ExceptionsRegisterPage } from './ExceptionsRegisterPage';

/** Central exceptions register (BE-039). */
export function opsExceptionsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'ops/exceptions', component: ExceptionsRegisterPage }),
  ];
}
