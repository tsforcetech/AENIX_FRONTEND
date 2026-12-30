/**
 * R3-PERM: "any of" gates shared by the live routes (live.ts), the menu (live-menu.ts) and Settings
 * (settings-catalog.ts). Each list is the contract x-permission of the operations the screen opens with
 * (AENIX contracts/openapi, backend 38d52f3); live-permissions.test.ts keeps them in step. UX only.
 */
/** Rate lookup route (contract anyOf of GET/POST /pricing/rate-lookup); the rateType branches are narrower. */
export const RATE_LOOKUP_ANY = [
  'pricing.buying_rate.view',
  'pricing.selling_rate.view',
  'pricing.price_list.view',
  'commercial.quotation.manage',
  'commercial.quotation.view',
] as const;
/** Financial reports tabs (ReportsPage TABS + VAT / AP settlement reconciliations). */
export const FINANCE_REPORTS_ANY = [
  'finance.statement.view',
  'finance.journal.view',
  'finance.reconciliation.view',
  'finance.collection.view',
  'finance.advance.view',
  'finance.revenue.review',
  'finance.vat.view',
  'finance.ap_settlement.view',
] as const;
/** Payables tabs: ageing / open items / vendor statement, and completed-not-invoiced. */
export const PAYABLES_ANY = ['finance.ap_settlement.view', 'finance.ap.view'] as const;
/** Automation monitor tabs (each tab gates itself). */
export const AUTOMATION_ANY = [
  'automation.dashboard.view',
  'automation.health.view',
  'automation.jobs.view',
  'automation.schedules.view',
  'automation.executions.view',
  'automation.dead_letters.view',
] as const;
/** Document settings tabs: layouts, document types, letterhead. */
export const DOCUMENT_SETTINGS_ANY = [
  'documents.template.view',
  'documents.type.view',
  'documents.branding.view',
] as const;
