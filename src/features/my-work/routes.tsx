import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { MyWorkPage } from './MyWorkPage';

export function myWorkRoutes(parent: AppParentRoute) {
  return [createRoute({ getParentRoute: () => parent, path: 'my-work', component: MyWorkPage })] as const;
}
