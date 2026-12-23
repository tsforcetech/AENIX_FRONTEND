import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { HelpPage } from './HelpPage';

/** The full in-app help guide (HELP-001). Open to every signed-in user. */
export function helpRoutes(parent: AppParentRoute) {
  return [createRoute({ getParentRoute: () => parent, path: 'help', component: HelpPage })];
}
