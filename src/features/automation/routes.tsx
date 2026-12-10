import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { AutomationPage } from './AutomationPage';

/** Automation monitor (FE-INT-07-A). */
export function automationRoutes(parent: AppParentRoute) {
  return [createRoute({ getParentRoute: () => parent, path: 'admin/automation', component: AutomationPage })];
}
