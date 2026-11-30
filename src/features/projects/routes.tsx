import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { ProjectsPage } from './ProjectsPage';

export function projectsRoutes(parent: AppParentRoute) {
  return [createRoute({ getParentRoute: () => parent, path: 'projects', component: ProjectsPage })] as const;
}
