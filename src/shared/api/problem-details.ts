/**
 * Error body normalised from Aenix.Api. The API returns several shapes (FE-INT-01 §7):
 * RFC 9457 problem details (`type`, `title`, `status`, `detail`), ASP.NET validation problems
 * (`errors`), legacy `{ error }` / `{ message }` objects and empty bodies. All are mapped here;
 * an unknown body is never treated as success.
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  correlationId?: string;
  /** Field validation errors keyed by field path (ASP.NET ValidationProblemDetails style). */
  errors?: Record<string, string[]>;
  /**
   * Machine code: legacy `{ error, code }` bodies (e.g. identity: HighRiskRoleRequiresApproval) or the
   * problem-details `errorCode` extension (e.g. SegregationOfDutiesViolation, handoff v1.7 §6.3).
   */
  code?: string;
  /** True when the server sent its own explanation (`{ error }`, `{ message }` or `{ errors: [..] }`). */
  explained?: boolean;
  /** Extra numeric/array fields some endpoints send with `{ error, code }` (e.g. batch grants' `createdCount`). */
  extra?: Record<string, unknown>;
}

export class ProblemDetailsError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails;
  readonly correlationId: string | undefined;

  constructor(problem: ProblemDetails, correlationId?: string) {
    super(problem.title ?? `Request failed with status ${problem.status}`);
    this.name = 'ProblemDetailsError';
    this.status = problem.status;
    this.problem = problem;
    this.correlationId = problem.correlationId ?? correlationId;
  }
}

export function isProblemDetailsError(error: unknown): error is ProblemDetailsError {
  return error instanceof ProblemDetailsError;
}

/** Normalise any response body into ProblemDetails without trusting its shape. */
export function toProblemDetails(status: number, body: unknown): ProblemDetails {
  if (body && typeof body === 'object') {
    const b = body as Record<string, unknown>;
    const list =
      Array.isArray(b.errors) && b.errors.every((e) => typeof e === 'string')
        ? (b.errors as string[]).join(' ')
        : undefined;
    const legacy = typeof b.error === 'string' ? b.error : typeof b.message === 'string' ? b.message : list;
    return {
      status: typeof b.status === 'number' ? b.status : status,
      title: typeof b.title === 'string' ? b.title : undefined,
      detail: typeof b.detail === 'string' ? b.detail : legacy,
      type: typeof b.type === 'string' ? b.type : undefined,
      traceId: typeof b.traceId === 'string' ? b.traceId : undefined,
      correlationId: typeof b.correlationId === 'string' ? b.correlationId : undefined,
      errors: isErrorMap(b.errors) ? b.errors : undefined,
      code: typeof b.code === 'string' ? b.code : typeof b.errorCode === 'string' ? b.errorCode : undefined,
      explained: typeof b.detail !== 'string' && !!legacy,
      extra:
        'createdCount' in b || 'bootstrapRequired' in b
          ? {
              createdCount: b.createdCount,
              createdGrants: b.createdGrants,
              bootstrapRequired: b.bootstrapRequired,
            }
          : undefined,
    };
  }
  return { status };
}

function isErrorMap(value: unknown): value is Record<string, string[]> {
  return (
    !!value &&
    typeof value === 'object' &&
    Object.values(value).every((v) => Array.isArray(v) && v.every((s) => typeof s === 'string'))
  );
}

/** Segregation of duties (LIVE-011): quotation approval answers 422, PO / sales invoice / vendor bank 409. */
export const SOD_CODE = 'SegregationOfDutiesViolation';
export const SOD_MESSAGE = "You can't approve a document you created. Ask another approver.";

/** BE-153: the requester of a price override cannot approve it (403, extensions.errorCode). */
export const SELF_APPROVAL_CODE = 'PriceOverrideSelfApprovalForbidden';
export const SELF_APPROVAL_MESSAGE = 'Another approver must approve your own request.';

/**
 * 400 for a retried create whose idempotency key the server already holds for different (or, for an older
 * conversion, unverifiable) details (JobService: "IdempotencyKey was already used with different …",
 * "IdempotencyKey references a legacy conversion …"). Nothing new was created; the user decides what next.
 */
export function isIdempotencyMismatch(error: unknown): boolean {
  return (
    isProblemDetailsError(error) &&
    error.status === 400 &&
    /IdempotencyKey (was already used|references)/i.test(error.problem.detail ?? '')
  );
}
export const IDEMPOTENCY_MISMATCH_MESSAGE =
  'This was already sent once with different details, so nothing new was created.';

export function isSodViolation(error: unknown): boolean {
  return isProblemDetailsError(error) && error.problem.code === SOD_CODE;
}

/** User-safe message: never surfaces server stack traces or raw detail for 5xx. */
export function userMessageFor(error: unknown): string {
  if (error instanceof NetworkError)
    return 'The AENIX server could not be reached. Check your connection and try again.';
  if (!isProblemDetailsError(error)) return 'Something went wrong. Please try again.';
  // Not a retry or a conflict: another person has to approve (no reload loop).
  if (isSodViolation(error)) return SOD_MESSAGE;
  if (error.problem.code === SELF_APPROVAL_CODE) return SELF_APPROVAL_MESSAGE;
  if (isIdempotencyMismatch(error))
    return `${IDEMPOTENCY_MISMATCH_MESSAGE} Server reason: ${error.problem.detail}`;
  switch (error.status) {
    case 401:
      return 'Your session has ended. Please sign in again.';
    case 423:
      return error.problem.detail ?? 'This account is temporarily locked.';
    case 429:
      return 'Too many attempts. Please wait a moment and try again.';
    case 403:
      // A rule refusal the server explains (e.g. high-risk role needs approval) beats the generic text.
      return error.problem.explained && error.problem.detail
        ? error.problem.detail
        : 'You do not have permission to perform this action.';
    case 404:
      return 'The requested record was not found or is not available to you.';
    case 409:
      return error.problem.explained && error.problem.detail
        ? error.problem.detail
        : 'This record was changed by someone else. Reload to see the latest version.';
    case 422:
    case 400:
      return error.problem.detail ?? error.problem.title ?? 'Please correct the highlighted fields.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

/** The request never got an HTTP response (offline, DNS, TLS, CORS block). Outcome of a write is unknown. */
export class NetworkError extends Error {
  readonly correlationId: string | undefined;
  constructor(correlationId?: string) {
    super('Network request failed');
    this.name = 'NetworkError';
    this.correlationId = correlationId;
  }
}
