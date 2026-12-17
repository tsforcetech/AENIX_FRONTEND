import {
  STANDARD_DOCUMENTS,
  STANDARD_EXCLUSIONS,
  STANDARD_INCLUSIONS,
  emptyProposal,
  withStandard,
  type Clause,
  type Proposal,
} from './proposal-format';

/**
 * "Start from" templates for a storage proposal (QUOTE-FAST). Content is derived from the company's
 * own storage proposals (ambient food, chiller food, dry storage per CBM, bulk storage per sq ft); no
 * customer details are kept. One click fills requirements, facility, scope, commercial conditions,
 * required documents, terms and the standard price lines. Lines are matched to the user's services by
 * name/code keywords (first keyword that matches wins); unmatched lines are reported, never invented.
 */
export type TemplateId = 'ambient' | 'chiller' | 'dry' | 'bulk' | 'blank';

export interface TemplateLine {
  /** Lower-case keywords tried in order against "<code> <name>" of each active service. */
  match: string[];
  description: string;
  note?: string;
  /** "On request" / "if required" lines start as "price later". */
  later?: boolean;
}

export interface ProposalTemplate {
  id: TemplateId;
  label: string;
  proposal: Proposal;
  lines: TemplateLine[];
}

const INSURANCE =
  'Insurance: The client insures the cargo at its own cost. We are liable only for direct loss or damage caused by our proven negligence or mishandling.';
const CLAUSES = {
  validity: { kind: 'validity', text: '' },
  space: { kind: 'text', text: 'All space is subject to availability.' },
  singleSku: { kind: 'text', text: 'We keep a single SKU and a single expiry on one pallet.' },
  insurance: { kind: 'text', text: INSURANCE },
  scope: {
    kind: 'text',
    text: 'Additional scope: Any work or value-added service not listed here is quoted and charged separately.',
  },
  compliance: {
    kind: 'text',
    text: 'Compliance: All goods stored must be permitted and comply fully with UAE laws and regulations.',
  },
  disposal: {
    kind: 'text',
    text: 'Disposal: The client removes and disposes of expired or damaged goods at its own cost.',
  },
  force: {
    kind: 'text',
    text: 'Force majeure: Neither party is liable for delays caused by events beyond reasonable control.',
  },
  confidential: {
    kind: 'text',
    text: 'Confidentiality: Both parties keep the commercial terms confidential.',
  },
} satisfies Record<string, Clause>;
const notice = (days: number): Clause => ({ kind: 'notice', text: String(days) });
const hours = (t: string): Clause => ({ kind: 'hours', text: t });
const HOURS_STD =
  'Monday to Friday 9 AM to 6 PM, Saturday 8 AM to 12 PM; closed on Sundays and public holidays.';

const pick = (all: readonly string[], on: readonly string[]) =>
  withStandard(
    all.map((t) => ({ text: t, on: on.includes(t) })),
    all,
  );

const FOOD_INCLUDED = [
  'Receipt, put-away and rack/floor storage',
  'Inbound and outbound handling',
  'Stock report',
  'Standard documentation support',
  'Carton-level handling only',
  'Single SKU/expiry on a single pallet',
];
const WMS_INCLUDED = [
  'Receipt, put-away and rack/floor storage',
  'Inbound and outbound handling',
  'Inventory management on WMS',
  'Monthly and daily stock report',
  'Standard documentation support',
];

const base = (o: Partial<Proposal>): Proposal => ({
  ...emptyProposal(),
  inclusions: pick(STANDARD_INCLUSIONS, []),
  exclusions: pick(STANDARD_EXCLUSIONS, STANDARD_EXCLUSIONS),
  documents: pick(STANDARD_DOCUMENTS, STANDARD_DOCUMENTS),
  handling: 'Warehouse',
  ...o,
});

const FOOD_CLAUSES: Clause[] = [
  CLAUSES.validity,
  CLAUSES.space,
  CLAUSES.singleSku,
  notice(15),
  CLAUSES.insurance,
  CLAUSES.scope,
  hours(HOURS_STD),
  CLAUSES.compliance,
  CLAUSES.disposal,
  CLAUSES.force,
  CLAUSES.confidential,
];

const foodLines = (storage: TemplateLine): TemplateLine[] => [
  storage,
  {
    match: ['inbound handling', 'inbound', 'handling in', 'handling'],
    description: 'Inbound palletised handling',
    note: 'Offloading, scan, put-away',
  },
  {
    match: ['outbound handling', 'outbound', 'handling out', 'handling'],
    description: 'Outbound palletised handling',
    note: 'Outward and loading',
  },
  {
    match: ['wrapping', 'shrink wrap', 'wrap'],
    description: 'Wrapping charges',
    note: 'Per pallet, if required',
  },
  {
    match: ['sorting'],
    description: 'Sorting charges',
    note: 'Per shipment (more than 5 SKUs or 5 expiries), if required',
  },
  {
    match: ['case picking', 'picking'],
    description: 'Case picking charges',
    note: 'Per case, in addition to outbound handling',
  },
  { match: ['catch weight'], description: 'Catch weight taking', note: 'Per shipment, if required' },
  { match: ['inventory management', 'inventory'], description: 'Inventory management', note: 'Per month' },
  {
    match: ['security deposit', 'deposit'],
    description: 'Refundable security deposit',
    note: 'One-time; refunded at the end of the contract',
  },
];

export const TEMPLATES: ProposalTemplate[] = [
  {
    id: 'ambient',
    label: 'Ambient food storage',
    proposal: base({
      startNote: 'Tentative',
      volumeUnit: 'Pallets',
      condition: 'Ambient 22–24 °C',
      storageType: 'Ambient 22–24 °C',
      inclusions: pick(STANDARD_INCLUSIONS, FOOD_INCLUDED),
      minBilling: '750',
      minBillingPer: 'month',
      invoiceCycle: 'Month end',
      releaseCondition: true,
      clauses: FOOD_CLAUSES,
    }),
    lines: foodLines({
      match: ['ambient storage', 'ambient', 'food storage', 'storage'],
      description: 'Ambient food storage',
      note: 'Per pallet per day occupied',
    }),
  },
  {
    id: 'chiller',
    label: 'Chiller storage',
    proposal: base({
      startNote: 'Immediate',
      volumeUnit: 'TBD',
      condition: 'Chiller +7 °C',
      storageType: 'Chiller +7 °C',
      inclusions: pick(STANDARD_INCLUSIONS, FOOD_INCLUDED),
      minBilling: '1500',
      minBillingPer: 'month',
      invoiceCycle: 'Month end',
      releaseCondition: true,
      clauses: FOOD_CLAUSES,
    }),
    lines: foodLines({
      match: ['chiller storage', 'chiller', 'cold storage', 'storage'],
      description: 'Chiller food storage',
      note: 'Per pallet per day occupied',
    }),
  },
  {
    id: 'dry',
    label: 'Dry storage (CBM)',
    proposal: base({
      startNote: 'Tentative',
      volumeUnit: 'CBM',
      condition: 'Dry',
      durationMonths: '6',
      storageType: 'Dry – racked',
      palletSpec: '100 × 120 × 150 cm, below 800 kg',
      inclusions: pick(STANDARD_INCLUSIONS, WMS_INCLUDED),
      invoiceCycle: 'Quarterly',
      clauses: [
        CLAUSES.validity,
        CLAUSES.insurance,
        CLAUSES.scope,
        hours(
          'Monday to Friday 9 AM to 5 PM, Saturday 9 AM to 12:30 PM; closed on Sundays and public holidays.',
        ),
        CLAUSES.compliance,
        CLAUSES.disposal,
        CLAUSES.force,
        CLAUSES.confidential,
      ],
    }),
    lines: [
      { match: ['dry storage', 'storage'], description: 'Dry storage', note: 'Per CBM per month' },
      {
        match: ['inbound handling', 'inbound', 'handling in', 'handling'],
        description: 'Inbound palletised handling',
        note: 'Offloading, scan, put-away',
      },
      {
        match: ['outbound handling', 'outbound', 'handling out', 'handling'],
        description: 'Outbound palletised handling',
        note: 'Outward and loading',
      },
      {
        match: ['repalletisation', 'repalletization', 'shrink wrap', 'wrapping'],
        description: 'Repalletisation and shrink wrap',
        note: 'Per pallet, if required',
      },
      { match: ['new pallet', 'pallet supply'], description: 'New pallet', note: 'If required' },
      {
        match: ['carton picking', 'picking'],
        description: 'Carton picking and segregation',
        note: 'Per carton / piece',
      },
      {
        match: ['inventory management', 'inventory'],
        description: 'Inventory management',
        note: 'Per month',
      },
      {
        match: ['value-added', 'value added', 'vas'],
        description: 'Value-added services',
        note: 'Labelling, kitting, repacking — on request',
        later: true,
      },
      { match: ['security deposit', 'deposit'], description: 'Refundable security deposit' },
      { match: ['transportation', 'transport', 'trip'], description: 'Transportation', note: 'Per trip' },
    ],
  },
  {
    id: 'bulk',
    label: 'Bulk storage (sq ft)',
    proposal: base({
      startNote: 'Tentative',
      volumeUnit: 'Sq ft',
      condition: 'Dry',
      durationMonths: '6',
      storageType: 'Dry – bulk (floor)',
      inclusions: pick(STANDARD_INCLUSIONS, WMS_INCLUDED),
      invoiceCycle: 'Month end',
      clauses: [
        CLAUSES.validity,
        CLAUSES.insurance,
        CLAUSES.scope,
        hours(HOURS_STD),
        CLAUSES.compliance,
        CLAUSES.disposal,
        CLAUSES.force,
        CLAUSES.confidential,
        notice(30),
        { kind: 'text', text: 'Minimum storage billing is one month’s rent.' },
        {
          kind: 'text',
          text: 'The client gives at least 15 days’ notice before the invoice date of any reduction in the allocated storage space.',
        },
      ],
    }),
    lines: [
      { match: ['bulk storage', 'storage'], description: 'Bulk storage', note: 'Per sq ft per month' },
      {
        match: ['5 ton forklift', 'forklift'],
        description: '5-ton forklift',
        note: 'Per hour; minimum 1 hour',
      },
      {
        match: ['3 ton forklift', 'forklift'],
        description: '3-ton forklift',
        note: 'Per hour; minimum 1 hour',
      },
      {
        match: ['security deposit', 'deposit'],
        description: 'Refundable security deposit',
        note: 'One month’s rent',
      },
      {
        match: ['value-added', 'value added', 'vas'],
        description: 'Value-added services',
        note: 'Labelling, repacking, repalletisation — on request',
        later: true,
      },
    ],
  },
  {
    id: 'blank',
    label: 'Blank',
    proposal: {
      ...emptyProposal(),
      inclusions: pick(STANDARD_INCLUSIONS, []),
      exclusions: pick(STANDARD_EXCLUSIONS, []),
      documents: pick(STANDARD_DOCUMENTS, []),
    },
    lines: [],
  },
];

export interface ServiceLike {
  id: string;
  code: string;
  name: string;
  status: string;
  uomCode?: string | null;
}

/** The template's lines matched to the user's active services; unmatched descriptions listed. */
export function matchTemplateLines(
  t: ProposalTemplate,
  services: readonly ServiceLike[],
): { lines: { line: TemplateLine; service: ServiceLike }[]; missing: string[] } {
  const active = services.filter((s) => s.status === 'Active');
  const hay = (s: ServiceLike) => `${s.code} ${s.name}`.toLowerCase();
  const lines: { line: TemplateLine; service: ServiceLike }[] = [];
  const missing: string[] = [];
  for (const line of t.lines) {
    let found: ServiceLike | undefined;
    for (const k of line.match) {
      found = active.find((s) => hay(s).includes(k));
      if (found) break;
    }
    if (found) lines.push({ line, service: found });
    else missing.push(line.description);
  }
  return { lines, missing };
}

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);

/** A fresh, independent copy of a template's proposal (lists and clauses are not shared). */
export const proposalFrom = (t: ProposalTemplate): Proposal => structuredClone(t.proposal);
