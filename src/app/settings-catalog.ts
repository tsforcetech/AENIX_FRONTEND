import {
  Bell,
  Building2,
  FileCog,
  FileUp,
  Globe2,
  Percent,
  Settings2,
  Tags,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { AUTOMATION_ANY, DOCUMENT_SETTINGS_ANY } from './gates';
import { MASTER_RESOURCES, masterGate, type MasterResource } from '@/features/master-data/registry';

/**
 * Settings hub catalogue (UX-002-A): every configuration screen that is connected (live), grouped the way an
 * administrator looks for them. Screens used in daily work stay in the module menu (src/app/live-menu.ts);
 * everything else that configures the system is listed here. Links are permission-filtered (UX only).
 */
export interface SettingsLink {
  label: string;
  to: string;
  permission?: string;
  /** Show the link when the user holds ANY of these codes (contract `anyOf`). UX only. */
  anyPermission?: readonly string[];
  /** Extra words that should find this link in the settings search. */
  keywords?: string;
}

export interface SettingsSection {
  key: string;
  title: string;
  description: string;
  icon: LucideIcon;
  links: SettingsLink[];
}

/** Masters shown in a module menu, not in Settings. */
const IN_MODULES = new Set([
  'customers',
  'vendors',
  'services',
  'service-packages',
  'chart-of-accounts',
  'cost-centres',
  'company-bank-accounts',
  'fx-rates',
]);

/** Registry group → settings section. */
const GROUP_SECTION: Record<MasterResource['group'], string> = {
  Organisation: 'organisation',
  'Geography & currency': 'regional',
  Tax: 'tax',
  'Parties & services': 'items',
  Documents: 'documents',
  'Transport & fleet': 'transport',
  Pricing: 'items',
  Commercial: 'sales',
  Accounts: 'accounts',
};

/** Parties & services masters that belong with sales rather than items. */
const SALES_PARTY_MASTERS = new Set(['company-types', 'industries', 'vendor-categories']);

const master = (r: MasterResource): SettingsLink => ({
  label: r.title,
  to: `/data/${r.key}`,
  ...masterGate(r),
});

function mastersFor(section: string): SettingsLink[] {
  return MASTER_RESOURCES.filter((r) => !IN_MODULES.has(r.key))
    .filter((r) =>
      SALES_PARTY_MASTERS.has(r.key) ? section === 'sales' : GROUP_SECTION[r.group] === section,
    )
    .map(master);
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    key: 'organisation',
    title: 'Organisation',
    description: 'Company profile, branches, departments and people.',
    icon: Building2,
    links: [
      {
        label: 'Company profile & setup status',
        to: '/setup',
        permission: 'master.company.view',
        keywords: 'company legal name trn readiness',
      },
      ...mastersFor('organisation'),
    ],
  },
  {
    key: 'users',
    title: 'Users & access',
    description: 'Who can sign in, what they can do, and portal access.',
    icon: Users,
    links: [
      { label: 'Users', to: '/admin/users', permission: 'identity.users.view' },
      { label: 'Roles & permissions', to: '/admin/roles', permission: 'identity.roles.view' },
      {
        label: 'Privilege approvals',
        to: '/admin/privilege-requests',
        permission: 'identity.approvals.manage',
      },
      {
        label: 'Portal access',
        to: '/admin/portal-access',
        anyPermission: ['identity.parties.bind', 'identity.users.view'],
      },
      { label: 'Portal administration', to: '/admin/portal', permission: 'portal.admin.view' },
      { label: 'Security audit', to: '/admin/security-audit', permission: 'identity.audit.view' },
      { label: 'Sign-in security', to: '/account/security', keywords: 'two-step mfa recovery codes' },
    ],
  },
  {
    key: 'tax',
    title: 'Taxes',
    description: 'VAT types and rates used on documents.',
    icon: Percent,
    links: mastersFor('tax'),
  },
  {
    key: 'regional',
    title: 'Regional & currency',
    description: 'Countries, cities, currencies and units of measure.',
    icon: Globe2,
    links: mastersFor('regional'),
  },
  {
    key: 'accounts',
    title: 'Accounting set-up',
    description: 'Account groups, document numbering and payment methods.',
    icon: Wallet,
    links: mastersFor('accounts'),
  },
  {
    key: 'sales',
    title: 'Sales & customers',
    description: 'Enquiry pipelines, terms and the lists used on sales documents.',
    icon: Tags,
    links: [
      { label: 'Enquiry pipelines', to: '/crm/pipelines', permission: 'commercial.config.view' },
      {
        label: 'Quotation templates',
        to: '/crm/quotation-templates',
        permission: 'commercial.config.view',
        keywords: 'proposal template quote',
      },
      {
        label: 'Customer categories',
        to: '/masters/customer-categories',
        permission: 'master.reference.view',
      },
      ...mastersFor('sales'),
    ],
  },
  {
    key: 'items',
    title: 'Items & billing set-up',
    description: 'Service categories, charge types, billing profiles and standard rates.',
    icon: Settings2,
    links: mastersFor('items'),
  },
  {
    key: 'transport',
    title: 'Transport & fleet',
    description: 'Locations, routes, vehicles, drivers and equipment.',
    icon: Truck,
    links: mastersFor('transport'),
  },
  {
    key: 'documents',
    title: 'Documents & printing',
    description: 'Document types, letterhead, print layouts and required papers.',
    icon: FileCog,
    links: [
      {
        label: 'Document settings',
        to: '/admin/documents',
        anyPermission: DOCUMENT_SETTINGS_ANY,
        keywords: 'letterhead layout template branding',
      },
      ...mastersFor('documents'),
    ],
  },
  {
    key: 'notifications',
    title: 'Notifications & automation',
    description: 'Messages the system sends and the background jobs behind them.',
    icon: Bell,
    links: [
      { label: 'My notifications', to: '/notifications', permission: 'notifications.view' },
      {
        label: 'Notification set-up',
        to: '/admin/notification-setup',
        permission: 'notifications.templates.view',
        keywords: 'templates rules email sms',
      },
      {
        label: 'Notification deliveries',
        to: '/admin/notification-deliveries',
        permission: 'notifications.deliveries.view',
      },
      { label: 'Automation monitor', to: '/admin/automation', anyPermission: AUTOMATION_ANY },
    ],
  },
  {
    key: 'imports',
    title: 'Data import',
    description: 'Bring data in from spreadsheets and keep your column mappings.',
    icon: FileUp,
    links: [
      { label: 'Data imports', to: '/imports', permission: 'operations.imports.view' },
      {
        label: 'Import mapping profiles',
        to: '/imports/mappings',
        permission: 'master.import_mappings.view',
      },
    ],
  },
];

/** Every settings path (exact or as a parent), used to highlight the gear while a settings screen is open. */
export function isSettingsPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/settings') return true;
  return SETTINGS_SECTIONS.some((s) => s.links.some((l) => clean === l.to || clean.startsWith(`${l.to}/`)));
}
