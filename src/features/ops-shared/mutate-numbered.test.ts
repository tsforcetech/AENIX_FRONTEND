import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import {
  jobFromSalesOrderExtra,
  jobReplayMessage,
  JOB_REPLAY_MESSAGE,
} from '@/features/commercial/conversions';
import { mutateNumbered, newNumberPin, type Row, type WriteVars } from './ops-ui';

/**
 * C9 (backend 38d52f3): a job conversion retried after "number taken" resends the same request with the
 * same idempotency key and only a new number (the number is no longer in the fingerprint); the direct
 * create keeps its number on a resubmit (its fingerprint still has it).
 */
type Outcome = { ok: Row } | { err: unknown };
function fakeWrite(outcomes: Outcome[]) {
  const sent: WriteVars[] = [];
  return {
    sent,
    mutate(v: WriteVars, o: { onSuccess: (r: Row | undefined) => void; onError: (e: unknown) => void }) {
      sent.push(v);
      const next = outcomes.shift() ?? { ok: {} };
      if ('ok' in next) o.onSuccess(next.ok);
      else o.onError(next.err);
    },
  };
}
const taken = () =>
  new ProblemDetailsError({ status: 409, title: 'Conflict', detail: 'Job number already exists.' });
const body = (v: WriteVars) => v.body as Row;

describe('mutateNumbered retries (C9)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 10, 20, 30));
  });
  afterEach(() => vi.useRealTimers());

  it('retries a taken number with the same idempotency key and the same request otherwise', () => {
    const extra = jobFromSalesOrderExtra('so-1', 'key-1');
    const w = fakeWrite([{ err: taken() }, { ok: { id: 'job-1', wasExistingConversion: false } }]);
    const done = vi.fn();
    mutateNumbered(
      w,
      'JOB',
      (n) => ({ method: 'post', path: '/jobs/from-sales-order', body: { ...extra, jobNumber: n } }),
      { onSuccess: done },
    );
    expect(w.sent.map((v) => body(v).jobNumber)).toEqual(['JOB-261230-102030', 'JOB-261230-102030-2']);
    expect(w.sent.map((v) => body(v).idempotencyKey)).toEqual(['key-1', 'key-1']);
    expect({ ...body(w.sent[1]!), jobNumber: null }).toEqual({ ...body(w.sent[0]!), jobNumber: null });
    expect(done).toHaveBeenCalledWith({ id: 'job-1', wasExistingConversion: false }, 'JOB-261230-102030-2');
  });

  it('stops on any other error and after three retries', () => {
    const onError = vi.fn();
    const other = new ProblemDetailsError({
      status: 400,
      title: 'Validation',
      detail: 'IdempotencyKey was already used with different request parameters.',
    });
    const w1 = fakeWrite([{ err: other }]);
    mutateNumbered(w1, 'JOB', (n) => ({ method: 'post', path: '/x', body: { jobNumber: n } }), {
      onSuccess: vi.fn(),
      onError,
    });
    expect(w1.sent).toHaveLength(1);
    expect(onError).toHaveBeenCalledWith(other);
    const w2 = fakeWrite([{ err: taken() }, { err: taken() }, { err: taken() }, { err: taken() }]);
    mutateNumbered(w2, 'JOB', (n) => ({ method: 'post', path: '/x', body: { jobNumber: n } }), {
      onSuccess: vi.fn(),
      onError,
    });
    expect(w2.sent).toHaveLength(4);
  });

  it('with a pin, a resubmit resends the last number sent (same fingerprint for the direct create)', () => {
    const pin = newNumberPin();
    const make = (n: string) => ({
      method: 'post' as const,
      path: '/jobs',
      body: { idempotencyKey: 'k', jobNumber: n },
    });
    const w = fakeWrite([{ err: taken() }, { err: new Error('network') }]);
    mutateNumbered(w, 'JOB', make, { onSuccess: vi.fn(), onError: vi.fn() }, pin);
    vi.setSystemTime(new Date(2026, 11, 30, 10, 25, 0));
    const w2 = fakeWrite([{ ok: { id: 'job-9' } }]);
    mutateNumbered(w2, 'JOB', make, { onSuccess: vi.fn() }, pin);
    expect(w.sent.map((v) => body(v).jobNumber)).toEqual(['JOB-261230-102030', 'JOB-261230-102030-2']);
    expect(body(w2.sent[0]!)).toEqual({ idempotencyKey: 'k', jobNumber: 'JOB-261230-102030-2' });
  });
});

describe('conversion replay flag (C7)', () => {
  it('says the job already existed only when the server says so', () => {
    expect(jobReplayMessage({ wasExistingConversion: true })).toBe(JOB_REPLAY_MESSAGE);
    expect(jobReplayMessage({ wasExistingConversion: false })).toBeUndefined();
    expect(jobReplayMessage({ wasExistingConversion: 'true' })).toBeUndefined();
    expect(jobReplayMessage(undefined)).toBeUndefined();
  });
});
