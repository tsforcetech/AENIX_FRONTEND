import { isProblemDetailsError, userMessageFor } from '@/shared/api/problem-details';
import type { Enquiry, Requirement } from './commercial-api';

/**
 * ENQ-FULL-1: the request behind the enquiry Edit screen. One PUT /enquiries/{id}
 * (UpdateEnquiryRequest; the enquiry part of API-ISS-027, closed in AENIX 803bfd5) carries the whole header and the complete
 * services list; the server saves it in one transaction (CommercialService.UpdateEnquiryAsync):
 *   - a row with `id` updates that saved service in place;
 *   - a row with `id: null` adds a service;
 *   - a saved service missing from the list is removed (an empty list removes them all).
 * Server rules this form cannot loosen: null for customer/source/type/pipeline/follow-up date keeps the
 * saved value; the pipeline can change only while the enquiry has no stage history; a converted,
 * Quoted, Closed or Cancelled enquiry cannot be edited (409).
 */

/** A row of the services grid. `id` is the saved requirement's id, '' for a new row. */
export type EditRow = Record<string, string>;

export interface EnquiryEditHeader {
  who: 'customer' | 'prospect';
  customerId: string;
  prospectName: string;
  companyName: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  subject: string;
  description: string;
  requiredByDate: string;
  branchId: string;
  sourceId: string;
  enquiryTypeId: string;
  pipelineId: string;
  nextAction: string;
  nextFollowUpDate: string;
}

const t = (v: string | null | undefined) => (v ?? '').trim();
const nul = (v: string | null | undefined) => t(v) || null;

/** The form's starting values from the saved enquiry. */
export function headerOf(e: Enquiry): EnquiryEditHeader {
  return {
    who: e.isProspect || !e.customerId ? 'prospect' : 'customer',
    customerId: e.customerId ?? '',
    prospectName: e.prospectName ?? '',
    companyName: e.companyName ?? '',
    contactPerson: e.contactPerson ?? '',
    contactEmail: e.contactEmail ?? '',
    contactPhone: e.contactPhone ?? '',
    subject: e.subject ?? '',
    description: e.description ?? '',
    requiredByDate: e.requiredByDate?.slice(0, 10) ?? '',
    branchId: e.branchId ?? '',
    sourceId: e.sourceId ?? '',
    enquiryTypeId: e.enquiryTypeId ?? '',
    pipelineId: e.pipelineId ?? '',
    nextAction: e.nextAction ?? '',
    nextFollowUpDate: e.nextFollowUpDate?.slice(0, 10) ?? '',
  };
}

/** Saved services as grid rows; each keeps its id so the server updates it in place. */
export function rowsOf(e: Enquiry): EditRow[] {
  return (e.requirements ?? []).map((r) => ({
    id: r.id,
    serviceId: r.serviceId,
    requirementDescription: r.requirementDescription ?? '',
    estimatedQuantity: String(r.estimatedQuantity ?? ''),
    unitOfMeasure: r.unitOfMeasure ?? '',
    expectedDate: r.expectedDate?.slice(0, 10) ?? '',
  }));
}

/** A row the user filled in (the id and the default quantity alone do not count). */
export const isFilledRow = (r: EditRow) =>
  Object.entries(r).some(([k, v]) => k !== 'id' && k !== 'estimatedQuantity' && t(v));

/** Fields the grid does not show; a saved row sends back what it had, a new row sends null. */
const HIDDEN = [
  'transportMode',
  'originLocation',
  'destinationLocation',
  'cargoRequirements',
  'warehouseRequirements',
  'remarks',
] as const;

/** UpdateEnquiryRequirementRequest[] in grid order; untouched blank rows are left out. */
export function requirementsBody(rows: EditRow[], saved: Requirement[]) {
  const byId = new Map(saved.map((r) => [r.id, r]));
  return rows.filter(isFilledRow).map((r) => {
    const id = t(r.id) || null;
    const was = id ? byId.get(id) : undefined;
    const hidden = Object.fromEntries(
      HIDDEN.map((k) => [k, (was?.[k] as string | null | undefined) ?? null]),
    ) as Record<(typeof HIDDEN)[number], string | null>;
    return {
      id,
      serviceId: t(r.serviceId),
      requirementDescription: nul(r.requirementDescription),
      ...hidden,
      estimatedQuantity: Number(t(r.estimatedQuantity)),
      unitOfMeasure: t(r.unitOfMeasure),
      expectedDate: nul(r.expectedDate),
    };
  });
}

/** The complete UpdateEnquiryRequest for one save. */
export function buildEnquiryUpdate(e: Enquiry, h: EnquiryEditHeader, rows: EditRow[]) {
  const prospect = h.who === 'prospect';
  return {
    contactPerson: nul(h.contactPerson),
    contactEmail: nul(h.contactEmail),
    contactPhone: nul(h.contactPhone),
    subject: t(h.subject),
    description: nul(h.description),
    requiredByDate: nul(h.requiredByDate),
    // Not on the form: the owner stays as saved.
    assignedUserId: e.assignedUserId,
    branchId: nul(h.branchId),
    concurrencyStamp: e.concurrencyStamp,
    customerId: prospect ? null : nul(h.customerId),
    isProspect: prospect,
    prospectName: prospect ? nul(h.prospectName) : null,
    companyName: prospect ? nul(h.companyName) : null,
    sourceId: nul(h.sourceId),
    enquiryTypeId: nul(h.enquiryTypeId),
    pipelineId: nul(h.pipelineId),
    // An empty string clears the next action (null would keep it).
    nextAction: t(h.nextAction),
    nextFollowUpDate: nul(h.nextFollowUpDate),
    requirements: requirementsBody(rows, e.requirements ?? []),
  };
}

/** Delete is offered only where the server would allow it (it still checks every link: 409). */
export const enquiryDeletable = (e: Pick<Enquiry, 'convertedQuotationId' | 'status'>) =>
  !e.convertedQuotationId && e.status !== 'Quoted';
/** The edit rules of UpdateEnquiryAsync: no edit once converted, Quoted, Closed or Cancelled. */
export const enquiryEditable = (e: Pick<Enquiry, 'convertedQuotationId' | 'status'>) =>
  !e.convertedQuotationId && !['Quoted', 'Closed', 'Cancelled'].includes(e.status);

/**
 * What the server said, for refusals that explain themselves (a linked document, a pipeline with stage
 * history, a stale stamp); everything else gets the standard safe message.
 */
export function serverReason(error: unknown): string {
  if (
    isProblemDetailsError(error) &&
    [400, 409, 412, 422].includes(error.status) &&
    error.problem.detail &&
    !/^\s*$/.test(error.problem.detail)
  )
    return error.problem.detail;
  return userMessageFor(error);
}

type SentUpdate = ReturnType<typeof buildEnquiryUpdate>;
type SavedEnquiry = Partial<
  Pick<
    Enquiry,
    'customerId' | 'sourceId' | 'enquiryTypeId' | 'pipelineId' | 'nextFollowUpDate' | 'requirements'
  >
>;

const sameDay = (a?: string | null, b?: string | null) => (a ?? '').slice(0, 10) === (b ?? '').slice(0, 10);
const reqKey = (r: { serviceId?: string | null; estimatedQuantity?: number | string | null }) =>
  `${r.serviceId ?? ''}:${Number(r.estimatedQuantity ?? 0)}`;

/**
 * Changes the server's reply does not show. An API without the full update (before V000058) accepts the
 * request but ignores the new fields, so the reply is compared with what was sent. A null field means
 * "keep as saved", so only fields that were sent are checked.
 */
export function unappliedChanges(sent: SentUpdate, saved: SavedEnquiry): string[] {
  const out: string[] = [];
  if (!sent.isProspect && sent.customerId && saved.customerId !== sent.customerId) out.push('customer');
  if (sent.sourceId && saved.sourceId !== sent.sourceId) out.push('source');
  if (sent.enquiryTypeId && saved.enquiryTypeId !== sent.enquiryTypeId) out.push('type');
  if (sent.pipelineId && saved.pipelineId !== sent.pipelineId) out.push('pipeline');
  if (sent.nextFollowUpDate && !sameDay(saved.nextFollowUpDate, sent.nextFollowUpDate))
    out.push('follow-up date');
  if (saved.requirements) {
    const a = sent.requirements.map(reqKey).sort().join('|');
    const b = saved.requirements.map(reqKey).sort().join('|');
    if (a !== b) out.push('services');
  }
  return out;
}
