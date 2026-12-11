/**
 * Home "Getting started" checklist (UX-002-A). Derived from GET /api/v1/master/setup-readiness
 * (EnterpriseSetupReadinessDto, contract 1.0.0-p12-002; master.company.view) plus the company bank account
 * list (GET /api/v1/accounts/company-bank-accounts; finance.funding_account.select), because readiness
 * carries no bank-account count (API-ISS-028 item 1). The server projects counts by category: a count in a
 * restricted category is reported as 0, so such a step is shown as "not visible to you", never as not done.
 */
export interface ReadinessStep {
  key: string;
  status: string;
}

export interface Readiness {
  checkedAtUtc: string;
  counts: Record<string, number | string | undefined>;
  steps: ReadinessStep[];
  restrictedCategories?: string[] | null;
}

export type StepState = 'done' | 'todo' | 'hidden';

export interface StepLink {
  label: string;
  to: string;
  permission?: string;
}

export interface SetupStep {
  key: string;
  title: string;
  description: string;
  state: StepState;
  links: StepLink[];
}

const num = (v: number | string | undefined) => {
  const n = typeof v === 'string' ? Number(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The eight set-up steps. `bankAccounts` is the number of active company bank/cash accounts, or undefined
 * when the user cannot read them.
 */
export function setupSteps(r: Readiness, bankAccounts: number | undefined): SetupStep[] {
  const restricted = new Set((r.restrictedCategories ?? []).map((c) => c.toLowerCase()));
  const c = r.counts;
  const visibleIn = (category: string, done: boolean): StepState =>
    restricted.has(category.toLowerCase()) ? 'hidden' : done ? 'done' : 'todo';
  const company = r.steps.find((s) => s.key === 'company_profile');
  return [
    {
      key: 'company',
      title: 'Company details',
      description: 'Legal name, address, contact details and TRN that appear on your documents.',
      state: company ? (/complete/i.test(company.status) ? 'done' : 'todo') : 'hidden',
      links: [{ label: 'Edit company profile', to: '/setup' }],
    },
    {
      key: 'users',
      title: 'Users & roles',
      description: 'Invite your team and give each person a role with the access they need.',
      state: visibleIn('Security', num(c.activeUsers) > 1 && num(c.activeRoles) > 0),
      links: [
        { label: 'Invite users', to: '/admin/users', permission: 'identity.users.view' },
        { label: 'Roles', to: '/admin/roles', permission: 'identity.roles.view' },
      ],
    },
    {
      key: 'parties',
      title: 'Customers & vendors',
      description: 'Add the companies you sell to and buy from.',
      state: visibleIn('Operations', num(c.activeCustomers) > 0 && num(c.activeVendors) > 0),
      links: [
        { label: 'Customers', to: '/data/customers', permission: 'master.customer.view' },
        { label: 'Vendors', to: '/data/vendors', permission: 'master.vendor.view' },
      ],
    },
    {
      key: 'services',
      title: 'Services & prices',
      description: 'List what you sell and set your selling rates.',
      state: visibleIn('Operations', num(c.activeServices) > 0),
      links: [
        { label: 'Services', to: '/data/services', permission: 'master.service.view' },
        { label: 'Selling rate cards', to: '/pricing/selling', permission: 'pricing.selling_rate.view' },
      ],
    },
    {
      key: 'tax',
      title: 'Tax (VAT)',
      description: 'Set the VAT rates used on quotations, invoices and bills.',
      state: num(c.activeVatRates) > 0 ? 'done' : 'todo',
      links: [{ label: 'VAT rates', to: '/data/vat-rates', permission: 'tax.config.view' }],
    },
    {
      key: 'numbering',
      title: 'Numbering',
      description: 'Choose how document numbers are generated for each document type.',
      state: num(c.activeNumberingSeries) > 0 ? 'done' : 'todo',
      links: [
        { label: 'Document numbering', to: '/data/numbering-series', permission: 'finance.invoice.view' },
      ],
    },
    {
      key: 'bank',
      title: 'Bank accounts',
      description: 'Add the bank and cash accounts you receive and pay money through.',
      state: bankAccounts === undefined ? 'hidden' : bankAccounts > 0 ? 'done' : 'todo',
      links: [
        {
          label: 'Bank & cash accounts',
          to: '/data/company-bank-accounts',
          permission: 'finance.funding_account.select',
        },
      ],
    },
    {
      key: 'coa',
      title: 'Chart of accounts',
      description: 'Review the ledger accounts your transactions are recorded in.',
      state: visibleIn('Finance', num(c.chartOfAccounts) > 0),
      links: [
        { label: 'Chart of accounts', to: '/data/chart-of-accounts', permission: 'finance.invoice.view' },
      ],
    },
  ];
}

/** Share of visible steps that are done, 0–100 (whole numbers); undefined when no step is visible. */
export function setupProgress(steps: SetupStep[]): { done: number; total: number; percent?: number } {
  const visible = steps.filter((s) => s.state !== 'hidden');
  const done = visible.filter((s) => s.state === 'done').length;
  return {
    done,
    total: visible.length,
    percent: visible.length ? Math.round((done / visible.length) * 100) : undefined,
  };
}

/** Active rows in the company bank account list (plain array or paged envelope). */
export function activeBankAccounts(data: unknown): number {
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { items?: unknown }).items)
      ? (data as { items: unknown[] }).items
      : [];
  return rows.filter((r) => !(r && typeof r === 'object' && (r as { isActive?: unknown }).isActive === false))
    .length;
}
