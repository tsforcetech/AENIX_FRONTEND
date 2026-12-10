import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { ArtifactPage } from './ArtifactPage';
import { DocumentSettingsPage } from './DocumentSettingsPage';
import { DocumentsPage } from './DocumentsPage';
import { TemplatePage } from './TemplatePage';

/** Documents library and document settings (FE-INT-07-B). */
export function documentsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'documents', component: DocumentsPage }),
    createRoute({ getParentRoute: () => parent, path: 'documents/$artifactId', component: ArtifactPage }),
    createRoute({ getParentRoute: () => parent, path: 'admin/documents', component: DocumentSettingsPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'admin/documents/templates/$templateId',
      component: TemplatePage,
    }),
  ];
}
