/**
 * Pure helpers of the live customer/vendor portals (FE-INT-07-E). No React, no network: unit tested.
 * Party isolation rules (PortalEndpoints.cs GetRequestedPartyContext / PortalAuthorizationService.cs):
 * the server picks the caller's primary active membership when no party headers are sent, and only
 * honours `X-Portal-Party-Type` / `X-Portal-Party-Id` for a membership the caller actually holds.
 * The UI therefore sends party headers only for a membership returned by GET /portal/me.
 */

export interface PartyRef {
  partyType: string;
  partyId: string;
}

export interface PartySelection extends PartyRef {
  /** The signed-in user the selection belongs to; a selection never carries over to another user. */
  userId: string;
}

export const PARTY_TYPE_HEADER = 'X-Portal-Party-Type';
export const PARTY_ID_HEADER = 'X-Portal-Party-Id';

const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Party headers for a request. Nothing is sent unless the user explicitly switched to one of their
 * own memberships (as listed by /portal/me) — never an id typed, guessed or taken from a URL.
 */
export function partyHeaders(
  selection: PartySelection | null,
  userId: string | undefined,
  memberships: readonly PartyRef[] | undefined,
): Record<string, string> | undefined {
  if (!selection || !userId || !sameId(selection.userId, userId)) return undefined;
  const held = memberships?.find(
    (m) => sameId(m.partyId, selection.partyId) && m.partyType === selection.partyType,
  );
  if (!held) return undefined;
  return { [PARTY_TYPE_HEADER]: held.partyType, [PARTY_ID_HEADER]: held.partyId };
}

/** Cache partition for one user + party, so data of one party is never shown for another. */
export function partyKey(userId: string | undefined, selection: PartySelection | null): string {
  if (!userId) return 'anonymous';
  if (selection && sameId(selection.userId, userId))
    return `${userId}:${selection.partyType}:${selection.partyId}`.toLowerCase();
  return `${userId}:primary`.toLowerCase();
}

/** Numbers arrive as number or numeric string (contract `integer|string`). */
export function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Upload rules the server enforces (PortalCollaborationAndDocumentService.cs ValidateAndDecodeFile). */
export const UPLOAD_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.csv', '.xlsx', '.txt'] as const;
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
export const UPLOAD_ACCEPT = UPLOAD_EXTENSIONS.join(',');

/** Why a chosen file cannot be uploaded, or undefined when it is acceptable. */
export function uploadProblem(file: { name: string; size: number }): string | undefined {
  const name = file.name.trim();
  if (!name) return 'Choose a file.';
  if (/\.\.|[/\\\0]/.test(name)) return 'Rename the file: its name contains characters that are not allowed.';
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  if (!(UPLOAD_EXTENSIONS as readonly string[]).includes(ext))
    return 'This file type is not accepted. Use PDF, PNG, JPG, CSV, XLSX or TXT.';
  if (file.size <= 0) return 'The file is empty.';
  if (file.size > UPLOAD_MAX_BYTES) return 'The file is larger than 10 MB.';
  return undefined;
}

/** A file name that is safe to save: no path parts, control or reserved characters; keeps the extension. */
export function safeFileName(name: string | undefined, fallback: string): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  const cleaned = base
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

/** Content type for a chosen file: the browser's guess, else from the extension (server checks bytes). */
export function contentTypeFor(file: { name: string; type: string }): string {
  if (file.type) return file.type;
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  return (
    {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.csv': 'text/csv',
      '.txt': 'text/plain',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }[ext] ?? 'application/octet-stream'
  );
}

/** Base64 of raw bytes (no data: prefix), as UploadPortalDocumentRequest.base64Content expects. */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  return btoa(bin);
}

/** Byte size in words people read. */
export function fileSize(bytes: unknown): string {
  const n = num(bytes);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Record types a party may attach documents, messages and exceptions to (PortalSourceOwnershipResolver.cs
 * AllowedResourceTypes; ownership is checked by the server). Labels are what the user sees.
 */
export const CUSTOMER_RESOURCE_TYPES = [
  { value: 'Job', label: 'Job' },
  { value: 'Quotation', label: 'Quotation' },
  { value: 'Enquiry', label: 'Enquiry' },
  { value: 'Contract', label: 'Contract' },
  { value: 'Project', label: 'Project' },
  { value: 'ServiceOrder', label: 'Service order' },
  { value: 'SalesInvoice', label: 'Invoice' },
  { value: 'CustomerReceipt', label: 'Receipt' },
] as const;

export const VENDOR_RESOURCE_TYPES = [
  { value: 'PurchaseOrder', label: 'Purchase order' },
  { value: 'Job', label: 'Job' },
  { value: 'WarehouseRelease', label: 'Release order' },
  { value: 'VendorPayment', label: 'Payment' },
] as const;

/** Customer quotation response actions (CustomerPortalService.cs RespondToQuotationAsync). */
export const QUOTATION_ACTIONS = ['Accept', 'Reject'] as const;
/** Vendor PO acknowledgement actions (VendorPortalService.cs AcknowledgePurchaseOrderAsync). */
export const PO_ACTIONS = ['Accept', 'Reject', 'Clarification'] as const;
/** Vendor work status values (VendorPortalService.cs SubmitWorkStatusAsync). */
export const WORK_STATUSES = ['InProgress', 'Completed', 'Delayed'] as const;
/** Internal review actions (PortalSubmissionReviewService.cs ReviewSubmissionAsync). */
export const REVIEW_ACTIONS = ['ApproveForProcessing', 'RequestClarification', 'Reject', 'Cancel'] as const;

/** Submission states after which no review or processing is possible. */
export const FINAL_SUBMISSION_STATES = ['Processed', 'Rejected', 'Cancelled'];

export function canReview(status: string): boolean {
  return !FINAL_SUBMISSION_STATES.includes(status) && status !== 'Processing';
}

export function canProcess(status: string): boolean {
  return status === 'ApprovedForProcessing' || status === 'ProcessingFailed';
}

/** Readable submission type ("VendorInvoiceSubmission" → "Vendor invoice"). */
export function submissionTypeLabel(t: string): string {
  return (
    {
      EnquiryRequest: 'Enquiry',
      QuotationResponse: 'Quotation response',
      ProductListUpload: 'Product list',
      ReleaseRequest: 'Release request',
      PaymentEvidence: 'Payment evidence',
      ExceptionClaim: 'Reported problem',
      PoAcknowledgement: 'Purchase order response',
      VendorCompletionClaim: 'Work status update',
      VendorGrnUpload: 'Goods received note',
      VendorPodUpload: 'Proof of delivery',
      VendorInvoiceSubmission: 'Vendor invoice',
    }[t] ?? t.replace(/([a-z])([A-Z])/g, '$1 $2')
  );
}

/** Parse the CSV the stock export returns, only to count rows for the confirmation message. */
export function csvRowCount(text: string): number {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  return Math.max(0, lines.length - 1);
}

// ---------------------------------------------------------------- vendor GRN upload (C5, CONTRACT-001/R1–R3)

/**
 * The general jobs list (GET /portal/vendor/jobs without warehouseId) returns one row per job and purchase order,
 * so a job with two POs appears twice. Rows are keyed by both.
 */
export const vendorJobKey = (j: { id: string; purchaseOrderId: string | null }) =>
  `${j.id}:${j.purchaseOrderId ?? '-'}`;

/** Why a warehouse is in the vendor's list (sourceRelation), in words. */
export function warehouseRelationText(w: { sourceRelation: string; requiresJobId: boolean }): string {
  if (w.requiresJobId) return 'Linked through a job assigned to you — choose the job.';
  switch (w.sourceRelation) {
    case 'WarehouseOperator':
      return 'You operate this warehouse — a job is optional.';
    case 'ReleaseOrderOperator':
      return 'You handle release orders here — a job is optional.';
    case 'GrnOperator':
      return 'You handle goods receipts here — a job is optional.';
    default:
      return 'A job is optional.';
  }
}

export interface GrnForm {
  warehouseId: string;
  jobId: string;
  referenceNumber: string;
  quantity: string;
  uomCode: string;
  notes: string;
}

/** Field problems before sending (the server repeats every check). */
export function grnFormProblems(f: GrnForm, requiresJobId: boolean | undefined): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.warehouseId) e.warehouseId = 'Choose the warehouse';
  else if (requiresJobId && !f.jobId) e.jobId = 'Choose the job the goods belong to';
  if (!f.referenceNumber.trim()) e.referenceNumber = 'Enter your GRN reference';
  if (f.quantity.trim() && !(Number(f.quantity) > 0)) e.quantity = 'Enter a quantity above zero';
  return e;
}

/** VendorGrnUploadRequest. `jobId` is always sent (null when none); the idempotency key is reused on retry. */
export function grnUploadBody(f: GrnForm, attachmentDocumentId: string | null, idempotencyKey: string) {
  const t = (v: string) => (v.trim() ? v.trim() : null);
  return {
    warehouseId: f.warehouseId,
    jobId: f.jobId || null,
    referenceNumber: f.referenceNumber.trim(),
    notes: t(f.notes),
    attachmentDocumentId,
    idempotencyKey,
    quantity: f.quantity.trim() ? Number(f.quantity) : null,
    uomCode: t(f.uomCode),
  };
}

/**
 * Text for a refused GRN upload. The server's reason (ProblemDetails.detail, "Code: message") is always kept;
 * known codes get a plain-language lead.
 */
export function grnUploadRefusal(
  status: number,
  detail: string | undefined,
): { title: string; reason?: string } {
  const d = detail?.trim() || undefined;
  const code = d?.match(/^([A-Za-z]+):/)?.[1];
  const lead: Record<string, string> = {
    JobIdRequiredForWarehouseGrn: 'This warehouse needs a job. Choose the job the goods belong to.',
    UnauthorizedWarehouseGrn:
      'You are not authorised to send a goods received note for this warehouse or job.',
    UnauthorizedJobAssignment: 'This job is not assigned to you.',
  };
  if (code && lead[code]) return { title: lead[code], reason: d };
  if (status === 403) return { title: 'The server refused this goods received note.', reason: d };
  if (status === 400) return { title: 'The goods received note could not be accepted.', reason: d };
  return { title: 'The goods received note was not sent.', reason: d };
}
