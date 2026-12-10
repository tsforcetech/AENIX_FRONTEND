import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { BatchPage } from './BatchPage';
import { ImportWizardPage } from './ImportWizardPage';
import { ImportsPage } from './ImportsPage';
import { MappingDetailPage, MappingsPage, NewMappingPage } from './MappingPages';

/** Shared operational import centre (FE-INT-07-D). */
export function importsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'imports', component: ImportsPage }),
    createRoute({ getParentRoute: () => parent, path: 'imports/new', component: ImportWizardPage }),
    createRoute({ getParentRoute: () => parent, path: 'imports/batches/$batchId', component: BatchPage }),
    createRoute({ getParentRoute: () => parent, path: 'imports/mappings', component: MappingsPage }),
    createRoute({ getParentRoute: () => parent, path: 'imports/mappings/new', component: NewMappingPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'imports/mappings/$profileId',
      component: MappingDetailPage,
    }),
  ];
}
