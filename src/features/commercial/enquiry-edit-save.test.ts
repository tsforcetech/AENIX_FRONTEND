import { describe, expect, it, vi } from 'vitest';
import { editSteps, saveEnquiryEdit, type EnquiryEditApi } from './enquiry-edit-save';

function fakeApi(opts: { failRow?: number; failHeader?: boolean; putStamp?: string | null } = {}) {
  const calls: string[] = [];
  let stamp = 's0';
  let rows = 0;
  const api: EnquiryEditApi = {
    putHeader: vi.fn((body: Record<string, unknown>) => {
      calls.push(`put:${String(body.concurrencyStamp)}`);
      if (opts.failHeader) return Promise.reject(new Error('header'));
      stamp = `${stamp}+`;
      return Promise.resolve(opts.putStamp === null ? {} : { concurrencyStamp: opts.putStamp ?? stamp });
    }),
    addRequirement: vi.fn((body: Record<string, unknown>, s: string) => {
      calls.push(`post:${String(body.serviceId)}:${s}:${String(body.concurrencyStamp)}`);
      if (opts.failRow === rows) return Promise.reject(new Error(`row ${rows}`));
      rows++;
      stamp = `${stamp}+`;
      return Promise.resolve({ id: `r${rows}` });
    }),
    latestStamp: vi.fn(() => {
      calls.push('get');
      return Promise.resolve(stamp);
    }),
  };
  return { api, calls };
}

const rows = [{ serviceId: 'a' }, { serviceId: 'b' }, { serviceId: 'c' }];

describe('saveEnquiryEdit', () => {
  it('skips the header PUT when the header is unchanged', async () => {
    const { api, calls } = fakeApi();
    const r = await saveEnquiryEdit({ header: null, rows: rows.slice(0, 1), stamp: 's0' }, api);
    expect(r).toEqual({ ok: true, headerSaved: false, rowsSaved: 1 });
    expect(api.putHeader).not.toHaveBeenCalled();
    expect(calls).toEqual(['post:a:s0:s0']);
  });

  it('chains stamps: PUT response stamp, then a fresh GET between rows', async () => {
    const { api, calls } = fakeApi();
    const steps: string[] = [];
    const r = await saveEnquiryEdit(
      { header: { subject: 'x' }, rows: rows.slice(0, 2), stamp: 's0' },
      api,
      (s, t) => steps.push(`${s}/${t}`),
    );
    expect(r.ok).toBe(true);
    expect(calls).toEqual(['put:s0', 'post:a:s0+:s0+', 'get', 'post:b:s0++:s0++']);
    expect(steps).toEqual(['1/3', '2/3', '3/3']);
  });

  it('reads the stamp again when the PUT response has none', async () => {
    const { api, calls } = fakeApi({ putStamp: null });
    await saveEnquiryEdit({ header: { subject: 'x' }, rows: rows.slice(0, 1), stamp: 's0' }, api);
    expect(calls).toEqual(['put:s0', 'get', 'post:a:s0+:s0+']);
  });

  it('stops at the first failing row and reports what was saved', async () => {
    const { api, calls } = fakeApi({ failRow: 1 });
    const r = await saveEnquiryEdit({ header: { subject: 'x' }, rows, stamp: 's0' }, api);
    expect(r).toMatchObject({ ok: false, headerSaved: true, rowsSaved: 1, failedRow: 1 });
    expect(calls).toEqual(['put:s0', 'post:a:s0+:s0+', 'get', 'post:b:s0++:s0++']);
    expect(api.addRequirement).toHaveBeenCalledTimes(2);
  });

  it('sends no rows when the header PUT fails', async () => {
    const { api } = fakeApi({ failHeader: true });
    const r = await saveEnquiryEdit({ header: { subject: 'x' }, rows, stamp: 's0' }, api);
    expect(r).toMatchObject({ ok: false, headerSaved: false, rowsSaved: 0, failedRow: null });
    expect(api.addRequirement).not.toHaveBeenCalled();
  });

  it('counts steps', () => {
    expect(editSteps({ header: null, rows: [] })).toBe(0);
    expect(editSteps({ header: {}, rows })).toBe(4);
  });
});
