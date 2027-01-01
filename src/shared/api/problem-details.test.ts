import {
  ProblemDetailsError,
  isIdempotencyMismatch,
  isSodViolation,
  toProblemDetails,
  userMessageFor,
} from './problem-details';

describe('toProblemDetails', () => {
  it('keeps typed RFC 9457 fields and validation errors', () => {
    const pd = toProblemDetails(422, { title: 'Invalid', status: 422, errors: { name: ['Required'] } });
    expect(pd).toMatchObject({ status: 422, title: 'Invalid', errors: { name: ['Required'] } });
  });

  it('ignores untyped garbage and falls back to the HTTP status', () => {
    expect(toProblemDetails(500, 'oops')).toEqual({ status: 500 });
    expect(toProblemDetails(400, { status: 'x', errors: { a: [1] } }).errors).toBeUndefined();
  });
});

describe('userMessageFor', () => {
  it.each([401, 403, 404, 409])('returns a safe message for %i', (status) => {
    const msg = userMessageFor(new ProblemDetailsError({ status, detail: 'at Aenix.Api.Secret()' }));
    expect(msg).not.toContain('Aenix.Api');
  });

  it('never exposes server detail for 5xx', () => {
    const msg = userMessageFor(
      new ProblemDetailsError({ status: 500, detail: 'System.NullReferenceException' }),
    );
    expect(msg).toBe('Something went wrong. Please try again.');
  });
});

describe('explained legacy refusals (identity endpoints)', () => {
  it('keeps the code and shows the server reason for an explained 403 or 409', () => {
    const p403 = toProblemDetails(403, {
      error: "Role 'Finance Admin' contains high-risk privileges and cannot be assigned directly.",
      code: 'HighRiskRoleRequiresApproval',
    });
    expect(p403.code).toBe('HighRiskRoleRequiresApproval');
    expect(userMessageFor(new ProblemDetailsError(p403))).toContain('high-risk privileges');
    const p409 = toProblemDetails(409, { error: 'Cannot delete role because it is currently assigned.' });
    expect(userMessageFor(new ProblemDetailsError(p409))).toContain('currently assigned');
  });

  it('joins a plain list of errors into the message', () => {
    const p = toProblemDetails(400, { errors: ['Passwords must have a digit.', 'Too short.'] });
    expect(p.detail).toBe('Passwords must have a digit. Too short.');
    expect(p.errors).toBeUndefined();
  });

  it('keeps the generic 403/409 text for problem-details bodies', () => {
    const p = toProblemDetails(409, {
      title: 'Conflict',
      status: 409,
      detail: 'Concurrency stamp mismatch.',
    });
    expect(userMessageFor(new ProblemDetailsError(p))).toMatch(/changed by someone else/);
  });
});

describe('segregation of duties (LIVE-011)', () => {
  const sod = (status: number) =>
    new ProblemDetailsError(
      toProblemDetails(status, {
        title: status === 422 ? 'UnprocessableEntity' : 'Conflict',
        status,
        detail: 'Segregation of duties: the creator cannot approve.',
        errorCode: 'SegregationOfDutiesViolation',
      }),
    );
  it('reads the errorCode extension', () => {
    expect(sod(422).problem.code).toBe('SegregationOfDutiesViolation');
  });
  it('gives one friendly message for 422 (quotation) and 409 (PO, invoice, bank)', () => {
    for (const s of [422, 409]) {
      expect(isSodViolation(sod(s))).toBe(true);
      expect(userMessageFor(sod(s))).toBe("You can't approve a document you created. Ask another approver.");
    }
  });
  it('leaves an ordinary conflict alone', () => {
    const plain = new ProblemDetailsError(toProblemDetails(409, { title: 'Conflict', status: 409 }));
    expect(isSodViolation(plain)).toBe(false);
    expect(userMessageFor(plain)).toBe(
      'This record was changed by someone else. Reload to see the latest version.',
    );
  });
});

describe('both error shapes and idempotency refusals (DEC30-CHK)', () => {
  it('normalises ProblemDetails errorCode and identity {error, code}, keeping the correlation id', () => {
    const pd = toProblemDetails(403, {
      title: 'Forbidden',
      status: 403,
      detail: 'Another approver must approve.',
      errorCode: 'PriceOverrideSelfApprovalForbidden',
      correlationId: 'corr-1',
    });
    expect(pd).toMatchObject({ code: 'PriceOverrideSelfApprovalForbidden', correlationId: 'corr-1' });
    expect(new ProblemDetailsError(pd, 'header-corr').correlationId).toBe('corr-1');
    const id = toProblemDetails(403, {
      error: 'Cannot change your own access.',
      code: 'SelfEscalationForbidden',
    });
    expect(id).toMatchObject({ code: 'SelfEscalationForbidden', detail: 'Cannot change your own access.' });
    expect(new ProblemDetailsError(id, 'header-corr').correlationId).toBe('header-corr');
    expect(userMessageFor(new ProblemDetailsError(id))).toBe('Cannot change your own access.');
  });
  it('explains a reused idempotency key with the server reason and no automatic retry', () => {
    const e = new ProblemDetailsError({
      status: 400,
      detail: 'IdempotencyKey was already used with different request parameters.',
    });
    expect(isIdempotencyMismatch(e)).toBe(true);
    expect(userMessageFor(e)).toBe(
      'This was already sent once with different details, so nothing new was created. Server reason: IdempotencyKey was already used with different request parameters.',
    );
    const legacy = new ProblemDetailsError({
      status: 400,
      detail:
        'IdempotencyKey references a legacy conversion whose original request equivalence cannot be reliably verified after subsequent job edits.',
    });
    expect(isIdempotencyMismatch(legacy)).toBe(true);
    expect(
      isIdempotencyMismatch(
        new ProblemDetailsError({ status: 409, detail: 'IdempotencyKey was already used' }),
      ),
    ).toBe(false);
  });
});
