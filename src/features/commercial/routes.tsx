import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { EnquiriesPage } from './EnquiriesPage';
import { EnquiryPage } from './EnquiryPage';
import { PipelinesPage } from './PipelinesPage';
import { QuotationPage } from './QuotationPage';
import { QuotationsPage } from './QuotationsPage';

/** Live (API) commercial: enquiries, quotations, enquiry pipelines (FE-INT-04-A). */
export function commercialRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'crm/enquiries', component: EnquiriesPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/enquiries/$id', component: EnquiryPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/quotations', component: QuotationsPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/quotations/$id', component: QuotationPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/pipelines', component: PipelinesPage }),
  ];
}
