import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { ContractPage } from './ContractPage';
import { ContractsPage } from './ContractsPage';
import { EnquiriesPage } from './EnquiriesPage';
import { EditEnquiryPage, NewEnquiryPage } from './EnquiryForm';
import { EditContractPage, NewContractPage } from './ContractEditorPage';
import { EditProjectPage, NewProjectPage } from './ProjectEditorPage';
import { EnquiryPage } from './EnquiryPage';
import { PipelinesPage } from './PipelinesPage';
import { ProjectPage } from './ProjectPage';
import { ProjectsPage } from './ProjectsPage';
import { EditQuotationPage, QuotationEditorPage } from './QuotationEditorPage';
import { QuickQuotePage } from './QuickQuotePage';
import { QuotationPage } from './QuotationPage';
import { QuotationsPage } from './QuotationsPage';
import { QuotationProposalPage } from './QuotationProposalPage';
import { QuotationTemplateEditorPage, QuotationTemplatesPage } from './QuotationTemplatesPage';
import { EditSalesOrderPage, SalesOrderEditorPage } from './SalesOrderEditorPage';
import { SalesOrderPage } from './SalesOrderPage';
import { SalesOrdersPage } from './SalesOrdersPage';
import { validateEditSearch } from '@/shared/ui/edit-link';

/** Live (API) commercial: enquiries, quotations, enquiry pipelines (FE-INT-04-A); sales orders (04-B); contracts, projects (04-C). */
export function commercialRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'crm/enquiries', component: EnquiriesPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/enquiries/new', component: NewEnquiryPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/enquiries/$id',
      component: EnquiryPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({ getParentRoute: () => parent, path: 'crm/enquiries/$id/edit', component: EditEnquiryPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/quotations', component: QuotationsPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotations/new',
      component: QuotationEditorPage,
      // "Copy to new quotation" (FE-INT-07-G) passes the source quotation id.
      validateSearch: (s: Record<string, unknown>): { copyFrom?: string } =>
        typeof s.copyFrom === 'string' && s.copyFrom ? { copyFrom: s.copyFrom } : {},
    }),
    createRoute({ getParentRoute: () => parent, path: 'crm/quotations/quick', component: QuickQuotePage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotations/$id',
      component: QuotationPage,
      validateSearch: validateEditSearch,
    }),
    // DOC-EDIT-1: the full edit screen (header, proposal and lines; one Save).
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotations/$id/edit',
      component: EditQuotationPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotations/$id/proposal',
      component: QuotationProposalPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotation-templates',
      component: QuotationTemplatesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotation-templates/new',
      component: QuotationTemplateEditorPage,
      // "Save as template" on a quotation passes the quotation id.
      validateSearch: (s: Record<string, unknown>): { from?: string } =>
        typeof s.from === 'string' && s.from ? { from: s.from } : {},
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/quotation-templates/$id',
      component: QuotationTemplateEditorPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'crm/pipelines', component: PipelinesPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/sales-orders', component: SalesOrdersPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/sales-orders/new',
      component: SalesOrderEditorPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/sales-orders/$id',
      component: SalesOrderPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/sales-orders/$id/edit',
      component: EditSalesOrderPage,
    }),
    createRoute({ getParentRoute: () => parent, path: 'crm/contracts', component: ContractsPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/contracts/new',
      component: NewContractPage,
      // "New contract from a quotation" starts with the quotation picker.
      validateSearch: (s: Record<string, unknown>): { from?: 'quotation' } =>
        s.from === 'quotation' ? { from: 'quotation' } : {},
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/contracts/$id/edit',
      component: EditContractPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/contracts/$id',
      component: ContractPage,
      validateSearch: validateEditSearch,
    }),
    createRoute({ getParentRoute: () => parent, path: 'crm/projects', component: ProjectsPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/projects/new', component: NewProjectPage }),
    createRoute({ getParentRoute: () => parent, path: 'crm/projects/$id/edit', component: EditProjectPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'crm/projects/$id',
      component: ProjectPage,
      validateSearch: validateEditSearch,
    }),
  ];
}
