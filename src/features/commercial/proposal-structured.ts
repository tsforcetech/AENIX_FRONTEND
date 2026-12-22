import {
  RELEASE_SENTENCE,
  emptyProposal,
  fromText,
  textDate,
  type Clause,
  type DocItem,
  type Proposal,
  type StartNote,
} from './proposal-format';
import type {
  ProposalDetailsDto,
  QuotationTemplateDto,
  RequiredDocumentDto,
  StructuredQuotation,
  TemplateLine,
  TermClauseDto,
} from './proposal-api';

/**
 * The structured proposal (COMMERCIAL-006, BE-133…BE-142) ↔ the editor's `Proposal` model.
 *
 * Saved as `proposalDetails` (requirements, facility, scope, conditions, notes), `commercialTermClauses`
 * (ordered, no length limit), `requiredDocuments` (from the master) and `remittanceBankAccountId`. The
 * numbered clause text also goes into `commercialTerms` so older readers still print the terms.
 * Quotations saved before COMMERCIAL-006 have none of these: `fromQuotation` falls back to the legacy
 * free-text reader (`fromText`, proposal-format.ts) so they open, show and print as sections.
 */

const str = (v: unknown) => (v == null ? '' : String(v).trim());
const orNull = (v: string) => (v.trim() ? v.trim() : null);
const num = (v: string) => {
  const n = Number(v.replace(/,/g, ''));
  return v.trim() && Number.isFinite(n) ? n : null;
};
const order = <T extends { displayOrder?: number | string | null }>(xs: T[] | null | undefined) =>
  [...(xs ?? [])].sort((a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0));

// ---- clauses ----
const NOTICE = /^Either party can terminate this contract by giving (\d+) days' written notice\.?$/i;

/** A clause as it is saved and printed: heading (may be empty) and text. */
export function clauseParts(c: Clause, validUntil: string): { title: string; text: string } {
  if (c.kind === 'validity')
    return {
      title: 'Validity',
      text: validUntil
        ? `This quotation is valid until ${textDate(validUntil)}.`
        : 'This quotation is valid for the period shown.',
    };
  if (c.kind === 'notice')
    return {
      title: c.title?.trim() ?? '',
      text: `Either party can terminate this contract by giving ${c.text.trim() || '15'} days' written notice.`,
    };
  if (c.kind === 'hours') return { title: 'Operating hours', text: c.text.trim() };
  return { title: c.title?.trim() ?? '', text: c.text.trim() };
}

/** One printed line for a clause: "Heading: text", or the text alone. */
export const clauseLine = (c: Clause, validUntil: string) => {
  const { title, text } = clauseParts(c, validUntil);
  return title && text ? `${title}: ${text}` : title || text;
};

/** The server's default heading for an untitled clause ("Clause 3") carries no meaning. */
const realTitle = (t: string) => (/^Clause \d+$/i.test(t) ? '' : t);

export function clauseFrom(d: TermClauseDto): Clause {
  const title = realTitle(str(d.title));
  const text = str(d.formattedText);
  const id = d.commercialTermsId ?? null;
  if (/^validity$/i.test(title)) return { kind: 'validity', text: '', title: 'Validity' };
  if (/^operating hours$/i.test(title) && !id) return { kind: 'hours', text };
  const n = NOTICE.exec(text);
  if (n && !id) return { kind: 'notice', text: n[1]!, title };
  return { kind: 'text', text, title, commercialTermsId: id };
}

// ---- documents ----
export function docFrom(d: RequiredDocumentDto): DocItem {
  return {
    partyDocumentRequirementId: d.partyDocumentRequirementId ?? null,
    documentTypeId: d.documentTypeId ?? null,
    name: str(d.documentName) || str(d.documentCode),
    isRequired: d.isRequired !== false,
    notes: str(d.notes) || undefined,
  };
}

// ---- details ----
const DURATION = /^(\d+(?:\.\d+)?)\s*months?$/i;

export function detailsFrom(d: ProposalDetailsDto | null | undefined, p: Proposal = emptyProposal()) {
  if (!d) return p;
  const note = str(d.serviceStartNote);
  const dur = str(d.expectedDuration);
  const release = str(d.goodsReleaseCondition);
  return {
    ...p,
    startDate: str(d.expectedServiceStartDate).slice(0, 10),
    startNote: (note === 'Immediate' || note === 'Tentative' ? note : '') as StartNote,
    cargo: str(d.cargoType),
    volume: d.estimatedVolume == null || d.estimatedVolume === '' ? '' : String(d.estimatedVolume),
    volumeUnit: str(d.estimatedVolumeUnit),
    condition: str(d.storageCondition),
    durationMonths: DURATION.exec(dur)?.[1] ?? dur,
    storageType: str(d.storageType),
    location: str(d.facilityNotes),
    handling: str(d.handlingResponsibility),
    palletSpec: str(d.palletSpecification),
    warehouseId: str(d.offeredWarehouseId),
    warehouseName: str(d.offeredWarehouseName),
    inclusions: (d.scopeInclusions ?? []).map((t) => ({ text: str(t), on: true })).filter((x) => x.text),
    exclusions: (d.scopeExclusions ?? []).map((t) => ({ text: str(t), on: true })).filter((x) => x.text),
    minBilling:
      d.minimumBillingAmount == null || d.minimumBillingAmount === '' ? '' : String(d.minimumBillingAmount),
    minBillingPer: str(d.minimumBillingPeriod) || 'month',
    invoiceCycle: str(d.invoiceCycle),
    releaseCondition: !!release,
    releaseText: release && release !== RELEASE_SENTENCE ? release : undefined,
    notes: str(d.additionalNotes),
  } satisfies Proposal;
}

/** True when the quotation carries the structured proposal (saved after COMMERCIAL-006). */
export const isStructured = (q: StructuredQuotation) =>
  !!q.proposalDetails || !!q.commercialTermClauses?.length || !!q.requiredDocuments?.length;

/** The quotation's proposal, structured when saved so, else read from the legacy text. */
export function fromQuotation(
  q: StructuredQuotation & { remarks?: string | null; commercialTerms?: string | null },
): Proposal {
  if (!isStructured(q)) {
    const p = fromText(q.remarks, q.commercialTerms);
    return { ...p, bankId: q.remittanceBankAccountId ?? '' };
  }
  const p = detailsFrom(q.proposalDetails);
  const notes = [p.notes, str(q.remarks)].filter(Boolean);
  return {
    ...p,
    notes: [...new Set(notes)].join('\n\n'),
    warehouseId: p.warehouseId || str(q.warehouseId),
    docs: order(q.requiredDocuments).map(docFrom),
    clauses: order(q.commercialTermClauses).map(clauseFrom),
    bankId: q.remittanceBankAccountId ?? '',
  };
}

export function toDetails(p: Proposal): ProposalDetailsDto | null {
  const on = (xs: Proposal['inclusions']) =>
    xs.filter((x) => x.on && x.text.trim()).map((x) => x.text.trim());
  const tbd = p.volumeUnit === 'TBD';
  const dur = p.durationMonths.trim();
  const d: ProposalDetailsDto = {
    expectedServiceStartDate: p.startNote === 'Immediate' ? null : orNull(p.startDate),
    serviceStartNote: orNull(p.startNote),
    cargoType: orNull(p.cargo),
    estimatedVolume: tbd ? null : num(p.volume),
    estimatedVolumeUnit: orNull(p.volumeUnit),
    storageCondition: orNull(p.condition),
    expectedDuration: dur ? (/^\d+(\.\d+)?$/.test(dur) ? `${dur} months` : dur) : null,
    facilityNotes: orNull(p.location),
    scopeInclusions: on(p.inclusions),
    scopeExclusions: on(p.exclusions),
    goodsReleaseCondition: p.releaseCondition ? p.releaseText?.trim() || RELEASE_SENTENCE : null,
    additionalNotes: orNull(p.notes),
    offeredWarehouseId: orNull(p.warehouseId),
    storageType: orNull(p.storageType),
    handlingResponsibility: orNull(p.handling),
    palletSpecification: orNull(p.palletSpec),
    minimumBillingAmount: num(p.minBilling),
    minimumBillingPeriod: num(p.minBilling) != null ? p.minBillingPer || 'month' : null,
    invoiceCycle: orNull(p.invoiceCycle),
  };
  const empty = Object.values(d).every((v) => v == null || (Array.isArray(v) && !v.length));
  return empty ? null : d;
}

export function toClauses(p: Proposal, validUntil: string) {
  return p.clauses
    .map((c) => ({ c, ...clauseParts(c, validUntil) }))
    .filter((x) => x.title || x.text)
    .map((x, i) => ({
      commercialTermsId: x.c.commercialTermsId ?? null,
      title: x.title,
      formattedText: x.text,
      displayOrder: i + 1,
    }));
}

export const toDocs = (p: Proposal) =>
  p.docs.map((d, i) => ({
    partyDocumentRequirementId: d.partyDocumentRequirementId,
    documentTypeId: d.documentTypeId,
    documentName: d.name || null,
    isRequired: d.isRequired,
    notes: d.notes?.trim() || null,
    displayOrder: i + 1,
  }));

/** "1. …\n2. …" — the clauses as one text, kept in `commercialTerms` for older readers. */
export const termsText = (p: Proposal, validUntil: string) =>
  p.clauses
    .map((c) => clauseLine(c, validUntil))
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)
    .join('\n');

/** The proposal fields of CreateQuotationRequest (POST, one call with the lines — BE-199). */
export function createBody(p: Proposal, validUntil: string) {
  const terms = termsText(p, validUntil);
  const clauses = toClauses(p, validUntil);
  const docs = toDocs(p);
  return {
    proposalDetails: toDetails(p),
    commercialTermClauses: clauses.length ? clauses : null,
    requiredDocuments: docs.length ? docs : null,
    commercialTerms: terms || null,
    remarks: null,
    warehouseId: p.warehouseId || null,
    remittanceBankAccountId: p.bankId || null,
  };
}

/**
 * The proposal fields of UpdateQuotationRequest (PUT). Omitted fields keep what is saved on the server,
 * so anything now empty is cleared explicitly (clear… flags). A legacy quotation's section text in
 * `remarks` is replaced by the structured proposal (its notes move to `additionalNotes`).
 */
export function updateBody(
  p: Proposal,
  validUntil: string,
  saved: StructuredQuotation & { remarks?: string | null },
) {
  const c = createBody(p, validUntil);
  return {
    proposalDetails: c.proposalDetails,
    clearProposalDetails: !c.proposalDetails,
    commercialTermClauses: c.commercialTermClauses ?? [],
    clearCommercialTermClauses: !c.commercialTermClauses,
    requiredDocuments: c.requiredDocuments ?? [],
    clearRequiredDocuments: !c.requiredDocuments,
    commercialTerms: c.commercialTerms ?? '',
    remarks: saved.remarks?.trim() ? '' : null,
    warehouseId: c.warehouseId,
    clearWarehouseId: !c.warehouseId && !!saved.warehouseId,
    remittanceBankAccountId: c.remittanceBankAccountId,
    clearRemittanceBankAccount: !c.remittanceBankAccountId && !!saved.remittanceBankAccountId,
  };
}

// ---- server templates (BE-142) ----
/** Template JSON is stored by the server with .NET property names (PascalCase); read either case. */
export function camelize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(camelize);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>).map(([k, x]) => [
        k[0]!.toLowerCase() + k.slice(1),
        camelize(x),
      ]),
    );
  return v;
}
function parseJson<T>(s: string | null | undefined): T | null {
  if (!s?.trim()) return null;
  try {
    return camelize(JSON.parse(s)) as T;
  } catch {
    return null;
  }
}

export interface AppliedTemplate {
  templateId: string;
  proposal: Proposal;
  lines: TemplateLine[];
  validityDays: number | null;
}

/** A server template as editor state: proposal defaults, clauses, documents, bank, warehouse and lines. */
export function fromTemplate(t: QuotationTemplateDto): AppliedTemplate {
  const h = t.template;
  const details = parseJson<ProposalDetailsDto>(h.proposalDefaultsJson);
  const clauses = parseJson<TermClauseDto[]>(h.commercialTermClausesJson) ?? [];
  const docs = parseJson<RequiredDocumentDto[]>(h.requiredDocumentsJson) ?? [];
  const p = detailsFrom(details);
  const days = Number(h.defaultValidityDays);
  return {
    templateId: h.id,
    proposal: {
      ...p,
      warehouseId: p.warehouseId || str(h.warehouseId),
      clauses: order(clauses).map(clauseFrom),
      docs: order(docs).map(docFrom),
      bankId: str(h.remittanceBankAccountId),
    },
    lines: [...t.lines].sort((a, b) => Number(a.lineOrder ?? 0) - Number(b.lineOrder ?? 0)),
    validityDays: Number.isFinite(days) && days > 0 ? days : null,
  };
}

/** The template request fields (CreateQuotationTemplateRequest / UpdateQuotationTemplateRequest). */
export function templateBody(p: Proposal) {
  // The validity clause is saved without a date; it reads back as "valid until <the quotation's date>".
  const clauses = toClauses(p, '');
  return {
    warehouseId: p.warehouseId || null,
    remittanceBankAccountId: p.bankId || null,
    proposalDefaults: toDetails(p),
    commercialTermClauses: clauses,
    requiredDocuments: toDocs(p),
  };
}
