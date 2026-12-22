/**
 * Storage proposal sections on a quotation (QUOTE-FAST, owner 2026-12-17).
 *
 * LEGACY READER. Since COMMERCIAL-006 (BE-133…BE-140) the proposal is saved structured
 * (proposal-structured.ts). Quotations saved before that kept the proposal as readable plain text in
 * `remarks` and `commercialTerms`; `fromText` still reads those so old quotations open, show and print
 * as sections. The text layout was:
 *
 * - `commercialTerms` ← the numbered terms clauses: "1. …\n2. …".
 * - `remarks` ← the other sections under fixed headings (REQUIREMENTS, FACILITY, SCOPE — INCLUDED,
 *   SCOPE — EXCLUDED, COMMERCIAL CONDITIONS, REQUIRED DOCUMENTS), one "- item" per line, followed by
 *   NOTES with the user's own remarks.
 *
 * `fromText` reads both back. Anything it does not recognise goes to Notes (remarks) or stays a clause
 * (terms), so nothing typed is ever lost; an old quotation with plain remarks opens with everything in
 * Notes. Payment days are not repeated here: they are the quotation's own `paymentTermsDays`.
 */

export type StartNote = '' | 'Immediate' | 'Tentative';
export interface CheckItem {
  text: string;
  on: boolean;
}
export type ClauseKind = 'validity' | 'notice' | 'hours' | 'text';
/**
 * A terms clause. For `notice` the text is the number of days; for `hours` the opening hours. A clause
 * from the commercial terms library (BE-140) keeps its `commercialTermsId`; `title` is the clause heading.
 */
export interface Clause {
  kind: ClauseKind;
  text: string;
  title?: string;
  commercialTermsId?: string | null;
}

/** A required document picked from the master (BE-139): a customer document requirement or a document type. */
export interface DocItem {
  partyDocumentRequirementId: string | null;
  documentTypeId: string | null;
  name: string;
  isRequired: boolean;
  notes?: string;
}

export interface Proposal {
  startDate: string;
  startNote: StartNote;
  cargo: string;
  volume: string;
  volumeUnit: string;
  condition: string;
  durationMonths: string;
  storageType: string;
  location: string;
  handling: string;
  palletSpec: string;
  inclusions: CheckItem[];
  exclusions: CheckItem[];
  minBilling: string;
  minBillingPer: string;
  invoiceCycle: string;
  releaseCondition: boolean;
  /** Legacy free-text documents (quotations saved before BE-139); shown, not re-saved. */
  documents: CheckItem[];
  clauses: Clause[];
  notes: string;
  /** Offered warehouse (BE-134); `location` holds the facility notes. */
  warehouseId: string;
  warehouseName: string;
  /** Required documents from the master (BE-139). */
  docs: DocItem[];
  /** Remittance bank account (BE-138), a company bank account id; shown masked. */
  bankId: string;
  /** The saved goods-release text when it is not the standard sentence. */
  releaseText?: string;
}

export const VOLUME_UNITS = ['Pallets', 'CBM', 'Sq ft', 'TBD'] as const;
export const CONDITIONS = ['Ambient 22–24 °C', 'Chiller +7 °C', 'Frozen', 'Dry'] as const;
export const STORAGE_TYPES = [
  'Ambient 22–24 °C',
  'Chiller +7 °C',
  'Frozen',
  'Dry – racked',
  'Dry – bulk (floor)',
] as const;
export const HANDLING = ['Warehouse', 'Client'] as const;
export const INVOICE_CYCLES = ['Month end', 'Quarterly', 'Per shipment'] as const;
export const BILLING_PERIODS = ['month', 'quarter'] as const;

export const RELEASE_SENTENCE =
  'If all stock is withdrawn at one time, the outstanding amount must be paid in full before the goods are released.';

export const STANDARD_INCLUSIONS = [
  'Receipt, put-away and rack/floor storage',
  'Inbound and outbound handling',
  'Inventory management on WMS',
  'Stock report',
  'Monthly and daily stock report',
  'Standard documentation support',
  'Carton-level handling only',
  'Single SKU/expiry on a single pallet',
];
export const STANDARD_EXCLUSIONS = [
  'Inland transportation / last-mile delivery',
  'Customs clearance and duties',
  'Insurance of stored goods',
  'Repacking, labelling, kitting (unless quoted)',
];
export const STANDARD_DOCUMENTS = [
  'Trade licence and VAT certificate',
  'ID copy of the authorised signatory',
  'Finance department details',
  'Operations department details',
  'Packing list of the cargo',
];

export const emptyProposal = (): Proposal => ({
  startDate: '',
  startNote: '',
  cargo: '',
  volume: '',
  volumeUnit: '',
  condition: '',
  durationMonths: '',
  storageType: '',
  location: '',
  handling: '',
  palletSpec: '',
  inclusions: [],
  exclusions: [],
  minBilling: '',
  minBillingPer: 'month',
  invoiceCycle: '',
  releaseCondition: false,
  documents: [],
  clauses: [],
  notes: '',
  warehouseId: '',
  warehouseName: '',
  docs: [],
  bankId: '',
});

// ---- dates ("30 Dec 2026"), fixed English so the text reads the same everywhere ----
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function textDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}
function isoFromText(t: string): string | undefined {
  const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(t.trim());
  if (!m) return undefined;
  const mi = MONTHS.findIndex((x) => x.toLowerCase() === m[2]!.toLowerCase());
  if (mi < 0) return undefined;
  return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
}

const amount = (s: string) => {
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) && s.trim() ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : s;
};

// ---- the readable pieces (also used for the one-line summaries) ----
export function startText(p: Proposal): string {
  if (p.startNote === 'Immediate') return 'Immediate';
  if (!p.startDate) return p.startNote === 'Tentative' ? 'To be confirmed' : '';
  return `${textDate(p.startDate)}${p.startNote === 'Tentative' ? ' (tentative)' : ''}`;
}
export function volumeText(p: Proposal): string {
  if (p.volumeUnit === 'TBD') return 'TBD';
  if (!p.volume.trim()) return '';
  return `${amount(p.volume.trim())}${p.volumeUnit ? ` ${p.volumeUnit}` : ''}`;
}
export function minBillingText(p: Proposal, currency: string): string {
  if (!p.minBilling.trim()) return '';
  return `${currency} ${amount(p.minBilling.trim())} per ${p.minBillingPer || 'month'}`;
}
export function clauseText(c: Clause, validUntil: string): string {
  if (c.kind === 'validity')
    return validUntil
      ? `Validity: This quotation is valid until ${textDate(validUntil)}.`
      : 'Validity: This quotation is valid for the period shown.';
  if (c.kind === 'notice')
    return `Either party can terminate this contract by giving ${c.text.trim() || '15'} days' written notice.`;
  if (c.kind === 'hours') return `Operating hours: ${c.text.trim()}`;
  return c.text.replace(/\s*\n\s*/g, ' ').trim();
}

const ON = (xs: CheckItem[]) => xs.filter((x) => x.on && x.text.trim()).map((x) => x.text.trim());
const line = (label: string, v: string) => (v.trim() ? [`- ${label}: ${v.trim()}`] : []);

export const HEADINGS = {
  req: 'REQUIREMENTS',
  facility: 'FACILITY',
  inc: 'SCOPE — INCLUDED',
  exc: 'SCOPE — EXCLUDED',
  cond: 'COMMERCIAL CONDITIONS',
  docs: 'REQUIRED DOCUMENTS',
  notes: 'NOTES',
} as const;
type SectionKey = keyof typeof HEADINGS;

/** The remarks text of each section (heading + items); empty sections are left out. */
export function remarksSections(p: Proposal, currency: string): { key: SectionKey; text: string }[] {
  const body: Record<Exclude<SectionKey, 'notes'>, string[]> = {
    req: [
      ...line('Start date', startText(p)),
      ...line('Cargo type', p.cargo),
      ...line('Volume', volumeText(p)),
      ...line('Storage condition', p.condition),
      ...line('Expected duration', p.durationMonths.trim() ? `${p.durationMonths.trim()} months` : ''),
    ],
    facility: [
      ...line('Storage type', p.storageType),
      ...line('Location', p.location),
      ...line('Handling by', p.handling),
      ...line('Pallet spec', p.palletSpec),
    ],
    inc: ON(p.inclusions).map((x) => `- ${x}`),
    exc: ON(p.exclusions).map((x) => `- ${x}`),
    cond: [
      ...line('Minimum billing', minBillingText(p, currency)),
      ...line('Invoice cycle', p.invoiceCycle),
      ...line('Goods release', p.releaseCondition ? RELEASE_SENTENCE : ''),
    ],
    docs: ON(p.documents).map((x) => `- ${x}`),
  };
  const out: { key: SectionKey; text: string }[] = [];
  for (const k of Object.keys(body) as (keyof typeof body)[])
    if (body[k].length) out.push({ key: k, text: [HEADINGS[k], ...body[k]].join('\n') });
  return out;
}

/** `remarks`: the sections, then the user's notes (no heading when there are no sections). */
export function toRemarks(p: Proposal, currency: string): string {
  const parts = remarksSections(p, currency).map((s) => s.text);
  const notes = p.notes.trim();
  if (!parts.length) return notes;
  if (notes) parts.push(`${HEADINGS.notes}\n${notes}`);
  return parts.join('\n\n');
}

/** `commercialTerms`: "1. …\n2. …". */
export function toTerms(p: Proposal, validUntil: string): string {
  return p.clauses
    .map((c) => clauseText(c, validUntil))
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)
    .join('\n');
}

export function toText(p: Proposal, o: { currency: string; validUntil: string }) {
  return { remarks: toRemarks(p, o.currency), commercialTerms: toTerms(p, o.validUntil) };
}

// ---- reading back ----
const HEADING_OF = new Map<string, SectionKey>(
  (Object.entries(HEADINGS) as [SectionKey, string][]).map(([k, v]) => [v, k]),
);

function parseClause(t: string): Clause {
  if (/^Validity:/i.test(t)) return { kind: 'validity', text: '' };
  const n = /^Either party can terminate this contract by giving (\d+) days' written notice\.$/i.exec(t);
  if (n) return { kind: 'notice', text: n[1]! };
  const h = /^Operating hours:\s*(.*)$/i.exec(t);
  if (h) return { kind: 'hours', text: h[1]! };
  return { kind: 'text', text: t };
}

export function parseTerms(terms: string | null | undefined): Clause[] {
  const out: string[] = [];
  let open = false;
  for (const raw of (terms ?? '').split(/\r?\n/)) {
    const t = raw.trim();
    if (!t) {
      open = false;
      continue;
    }
    const m = /^\d+[.)]\s+(.*)$/.exec(t);
    if (m) {
      out.push(m[1]!.trim());
      open = true;
    } else if (open && out.length) out[out.length - 1] += ` ${t}`;
    else {
      out.push(t);
      open = true;
    }
  }
  return out.map(parseClause);
}

export function fromText(remarks: string | null | undefined, terms: string | null | undefined): Proposal {
  const p = emptyProposal();
  p.clauses = parseTerms(terms);
  const notes: string[] = [];
  let section: SectionKey | undefined;
  const lost = (s: string) => notes.push(s);
  for (const raw of (remarks ?? '').split(/\r?\n/)) {
    const t = raw.trim();
    const heading = HEADING_OF.get(t);
    if (heading) {
      section = heading;
      continue;
    }
    if (section === 'notes' || !section) {
      notes.push(raw.replace(/\s+$/, ''));
      continue;
    }
    if (!t) continue;
    if (!t.startsWith('- ')) {
      lost(t);
      continue;
    }
    const item = t.slice(2).trim();
    if (section === 'inc') p.inclusions.push({ text: item, on: true });
    else if (section === 'exc') p.exclusions.push({ text: item, on: true });
    else if (section === 'docs') p.documents.push({ text: item, on: true });
    else if (!readField(p, section, item)) lost(item);
  }
  // Trim blank lines at the start/end of the notes, keep the inside as typed.
  while (notes.length && !notes[0]!.trim()) notes.shift();
  while (notes.length && !notes[notes.length - 1]!.trim()) notes.pop();
  p.notes = notes.join('\n');
  return p;
}

function readField(p: Proposal, section: SectionKey, item: string): boolean {
  const m = /^([^:]+):\s*(.*)$/.exec(item);
  if (!m) return false;
  const [, label, v] = m as unknown as [string, string, string];
  const key = `${section}|${label.trim().toLowerCase()}`;
  switch (key) {
    case 'req|start date': {
      if (v === 'Immediate') p.startNote = 'Immediate';
      else if (v === 'To be confirmed') p.startNote = 'Tentative';
      else {
        const tent = / \(tentative\)$/.exec(v);
        const iso = isoFromText(tent ? v.slice(0, tent.index) : v);
        if (!iso) return false;
        p.startDate = iso;
        p.startNote = tent ? 'Tentative' : '';
      }
      return true;
    }
    case 'req|cargo type':
      p.cargo = v;
      return true;
    case 'req|volume': {
      if (v === 'TBD') {
        p.volumeUnit = 'TBD';
        return true;
      }
      const vm = /^([\d,.]+)(?:\s+(.+))?$/.exec(v);
      if (!vm) return false;
      p.volume = vm[1]!.replace(/,/g, '');
      p.volumeUnit = vm[2] ?? '';
      return true;
    }
    case 'req|storage condition':
      p.condition = v;
      return true;
    case 'req|expected duration': {
      const dm = /^(\d+(?:\.\d+)?) months?$/.exec(v);
      if (!dm) return false;
      p.durationMonths = dm[1]!;
      return true;
    }
    case 'facility|storage type':
      p.storageType = v;
      return true;
    case 'facility|location':
      p.location = v;
      return true;
    case 'facility|handling by':
      p.handling = v;
      return true;
    case 'facility|pallet spec':
      p.palletSpec = v;
      return true;
    case 'cond|minimum billing': {
      const bm = /^[A-Z]{3} ([\d,.]+) per (\w+)$/.exec(v);
      if (!bm) return false;
      p.minBilling = bm[1]!.replace(/,/g, '');
      p.minBillingPer = bm[2]!;
      return true;
    }
    case 'cond|invoice cycle':
      p.invoiceCycle = v;
      return true;
    case 'cond|goods release':
      if (v !== RELEASE_SENTENCE) return false;
      p.releaseCondition = true;
      return true;
    default:
      return false;
  }
}

/** True when the remarks/terms hold proposal sections (not just plain notes). */
export const hasSections = (p: Proposal) => remarksSections(p, 'AED').length > 0 || p.clauses.length > 0;

/** A checklist with the standard items first (ticked when present), then the custom ones. */
export function withStandard(items: CheckItem[], standard: readonly string[]): CheckItem[] {
  const low = (s: string) => s.trim().toLowerCase();
  const have = new Map(items.map((x) => [low(x.text), x]));
  return [
    ...standard.map((s) => ({ text: s, on: have.get(low(s))?.on ?? false })),
    ...items.filter((x) => !standard.some((s) => low(s) === low(x.text))),
  ];
}
