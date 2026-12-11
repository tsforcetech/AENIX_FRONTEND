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
  category?: string;
  label?: string;
  isMandatory?: boolean;
  count?: number | string;
  notes?: string | null;
  /** v1.7 (LIVE-026): what is still missing for this step, e.g. "ActiveVendors", "IncompleteServices (1/7)". */
  missingPrerequisites?: string[] | null;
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
      description: serviceDescription(c),
      // Done once a service is ready to sell; one incomplete service does not block the others.
      state: visibleIn(
        'Operations',
        c.readyServices === undefined ? num(c.activeServices) > 0 : num(c.readyServices) > 0,
      ),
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

/** Plain words for the services step, with the server's ready / incomplete counts when it sends them. */
export function serviceDescription(c: Readiness['counts']): string {
  const base = 'List what you sell and set your selling rates.';
  if (c.readyServices === undefined && c.incompleteServices === undefined) return base;
  const active = num(c.activeServices);
  const ready = num(c.readyServices);
  const incomplete = num(c.incompleteServices);
  if (!active) return base;
  const counts = `${ready} of ${active} active service${active === 1 ? '' : 's'} ready to use`;
  return incomplete
    ? `${counts}; ${incomplete} incomplete. A newly added service stays incomplete until its charge type, VAT and billing defaults are set — the ready services can still be used.`
    : `${counts}.`;
}

/** "IncompleteServices (1/7)" → "Incomplete services (1/7)", "ActiveVatRates" → "VAT rates". */
export function prerequisiteLabel(code: string): string {
  const m = /^([A-Za-z]+)\s*(.*)$/.exec(code.trim());
  if (!m) return code;
  const words = m[1]!
    .replace(/^Active(?=[A-Z])/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/\bvat\b/g, 'VAT');
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return m[2] ? `${label} ${m[2]}` : label;
}

export interface ServerCheck {
  key: string;
  label: string;
  status: string;
  notes?: string;
  missing: string[];
}

/** The server's own readiness steps (labels, status, notes and missing prerequisites), as reported. */
export function serverChecks(r: Readiness): ServerCheck[] {
  return r.steps.map((s) => ({
    key: s.key,
    label: s.label || s.key,
    status: s.status,
    notes: s.notes ?? undefined,
    missing: (s.missingPrerequisites ?? []).map(prerequisiteLabel),
  }));
}
