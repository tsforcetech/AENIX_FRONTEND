import { planDocEdit, progressLabel, runDocEdit, stampIn, type EditRequest } from './doc-edit-sequence';

interface L {
  key: number;
  id?: string;
  name: string;
  dirty?: boolean;
}

const plan = (lines: L[], headerChanged: boolean, savedIds = ['a', 'b', 'c']) =>
  planDocEdit<L>({
    headerChanged,
    header: (s) => ({ method: 'put', path: '/doc', body: { concurrencyStamp: s } }),
    savedIds,
    lines,
    idOf: (l) => l.id,
    keyOf: (l) => l.key,
    changed: (l) => !!l.dirty,
    label: (l, n) => `Line ${n} – ${l.name}`,
    removedLabel: (id) => `Remove ${id}`,
    remove: (id, s) => ({ method: 'delete', path: `/doc/lines/${id}?concurrencyStamp=${s}` }),
    update: (l, id, s) => ({ method: 'put', path: `/doc/lines/${id}`, body: { name: l.name, s } }),
    add: (l, s) => ({ method: 'post', path: '/doc/lines', body: { name: l.name, s } }),
  });

describe('planDocEdit', () => {
  it('skips an unchanged header and unchanged lines', () => {
    expect(
      plan(
        [
          { key: 1, id: 'a', name: 'A' },
          { key: 2, id: 'b', name: 'B' },
          { key: 3, id: 'c', name: 'C' },
        ],
        false,
      ),
    ).toEqual([]);
  });

  it('orders the steps header → removes → updates → adds, whatever the grid order', () => {
    const steps = plan(
      [
        { key: 9, name: 'New first' },
        { key: 3, id: 'c', name: 'C2', dirty: true },
        { key: 1, id: 'a', name: 'A' },
      ],
      true,
    );
    expect(steps.map((s) => [s.kind, s.label])).toEqual([
      ['header', 'Details'],
      ['remove', 'Remove b'],
      ['update', 'Line 2 – C2'],
      ['add', 'Line 1 – New first'],
    ]);
    expect(steps[2]).toMatchObject({ lineKey: 3, lineId: 'c' });
    expect(steps[3]).toMatchObject({ lineKey: 9 });
    expect(steps[3]!.lineId).toBeUndefined();
  });

  it('removes every saved line that left the grid', () => {
    const steps = plan([{ key: 5, name: 'Only new' }], false);
    expect(steps.map((s) => s.kind)).toEqual(['remove', 'remove', 'remove', 'add']);
    expect(steps.slice(0, 3).map((s) => s.lineId)).toEqual(['a', 'b', 'c']);
  });

  it('ignores ids the screen does not manage (e.g. lines kept as they are)', () => {
    const steps = plan([{ key: 1, id: 'a', name: 'A', dirty: true }], false, ['a']);
    expect(steps.map((s) => s.kind)).toEqual(['update']);
  });
});

describe('runDocEdit', () => {
  const steps = plan(
    [
      { key: 3, id: 'c', name: 'C2', dirty: true },
      { key: 1, id: 'a', name: 'A' },
      { key: 9, name: 'New' },
    ],
    true,
  );

  it('chains the stamp: document responses directly, line responses through a GET', async () => {
    const sent: EditRequest[] = [];
    const refetch = vi.fn(async () => ({ concurrencyStamp: `g${refetch.mock.calls.length}` }));
    const progress: string[] = [];
    const r = await runDocEdit(steps, {
      stamp: 's0',
      send: async (req) => {
        sent.push(req);
        // header PUT and line DELETE answer with the document; line PUT/POST with the line only.
        if (req.method === 'put' && req.path === '/doc') return { concurrencyStamp: 's1', lines: [] };
        if (req.method === 'delete') return { concurrencyStamp: 's2', lines: [] };
        return { id: 'line' };
      },
      refetch,
      onStep: (n, total) => progress.push(progressLabel(n, total)),
    });
    expect(r).toEqual({ ok: true, done: 4, stamp: 'g1' });
    expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual([
      'put /doc',
      'delete /doc/lines/b?concurrencyStamp=s1',
      'put /doc/lines/c',
      'post /doc/lines',
    ]);
    expect(sent[0]!.body).toEqual({ concurrencyStamp: 's0' });
    expect(sent[2]!.body).toEqual({ name: 'C2', s: 's2' });
    expect(sent[3]!.body).toEqual({ name: 'New', s: 'g1' });
    // No GET after the last step: the screen reloads the document itself.
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(progress).toEqual(['Saving 1 of 4…', 'Saving 2 of 4…', 'Saving 3 of 4…', 'Saving 4 of 4…']);
  });

  it('stops at the first failure and says which step failed', async () => {
    const sent: string[] = [];
    const boom = new Error('Manual reason required.');
    const r = await runDocEdit(steps, {
      stamp: 's0',
      send: async (req) => {
        sent.push(`${req.method} ${req.path}`);
        if (req.method === 'delete') throw boom;
        return { concurrencyStamp: 'x' };
      },
      refetch: async () => ({ concurrencyStamp: 'never' }),
    });
    expect(r).toMatchObject({ ok: false, done: 1, index: 1, error: boom });
    expect(!r.ok && r.failed.kind).toBe('remove');
    expect(sent).toEqual(['put /doc', 'delete /doc/lines/b?concurrencyStamp=x']);
  });

  it('reports the next step when the stamp cannot be read after a saved step', async () => {
    const r = await runDocEdit(steps.slice(2), {
      stamp: 's0',
      send: async () => ({ id: 'line' }),
      refetch: async () => {
        throw new Error('offline');
      },
    });
    expect(r).toMatchObject({ ok: false, done: 1, index: 1 });
    expect(!r.ok && r.failed.kind).toBe('add');
  });

  it('does nothing for no steps', async () => {
    const send = vi.fn();
    expect(await runDocEdit([], { stamp: 's', send, refetch: vi.fn() })).toEqual({
      ok: true,
      done: 0,
      stamp: 's',
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('helpers', () => {
  it('reads a stamp only from a document-shaped response', () => {
    expect(stampIn({ concurrencyStamp: 'abc' })).toBe('abc');
    expect(stampIn({ id: 'l' })).toBeUndefined();
    expect(stampIn(null)).toBeUndefined();
    expect(stampIn({ concurrencyStamp: '' })).toBeUndefined();
  });
  it('words the progress', () => {
    expect(progressLabel(1, 1)).toBe('Saving…');
    expect(progressLabel(3, 5)).toBe('Saving 3 of 5…');
  });
});
