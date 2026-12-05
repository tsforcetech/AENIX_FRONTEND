import { setRuntimeConfig } from '@/shared/config/runtime';
import { CORRELATION_HEADER } from './correlation';
import { api, clearCsrf, onSessionExpired, resolveApiUrl, setFetchForTests } from './http';
import { NetworkError, ProblemDetailsError } from './problem-details';

type Call = { url: string; init: RequestInit };

function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  setFetchForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  }) as typeof fetch);
  return calls;
}

const csrfResponse = () => Response.json({ headerName: 'X-XSRF-TOKEN', requestToken: 'tok-1' });

beforeEach(() => {
  setRuntimeConfig({ apiBaseUrl: 'https://aenix.example/', environment: 'test' });
  clearCsrf();
});
afterEach(() => setFetchForTests(undefined));

describe('API transport', () => {
  it('resolves contract paths without duplicating /api and keeps query values', () => {
    const u = resolveApiUrl('/api/v1/master/customer-categories', { page: 2, q: 'a b', empty: '' });
    expect(u.pathname).toBe('/api/v1/master/customer-categories');
    expect(u.searchParams.get('page')).toBe('2');
    expect(u.searchParams.get('q')).toBe('a b');
    expect(u.searchParams.has('empty')).toBe(false);
    expect(() => resolveApiUrl('master/x')).toThrow(/contract path/);
  });

  it('GET sends cookies and a correlation id, but no CSRF header', async () => {
    const calls = mockFetch(() => Response.json([{ id: '1' }]));
    expect(await api.get('/api/v1/master/customer-categories')).toEqual([{ id: '1' }]);
    expect(calls).toHaveLength(1);
    const h = new Headers(calls[0]!.init.headers);
    expect(calls[0]!.init.credentials).toBe('include');
    expect(h.get(CORRELATION_HEADER)).toMatch(/^[0-9a-f-]{36}$/);
    expect(h.has('X-XSRF-TOKEN')).toBe(false);
  });

  it('unsafe methods fetch the antiforgery token once and send it in the server-named header', async () => {
    const calls = mockFetch((url) =>
      url.endsWith('/auth/csrf') ? csrfResponse() : Response.json({ ok: true }, { status: 201 }),
    );
    await api.post('/api/v1/master/customer-categories', { code: 'A', name: 'B' });
    await api.post('/api/v1/master/customer-categories', { code: 'C', name: 'D' });
    expect(calls.filter((c) => c.url.endsWith('/auth/csrf'))).toHaveLength(1);
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(new Headers(post.init.headers).get('X-XSRF-TOKEN')).toBe('tok-1');
    expect(post.init.body).toBe(JSON.stringify({ code: 'A', name: 'B' }));
  });

  it('maps legacy { error } bodies and problem details to ProblemDetailsError with the server correlation id', async () => {
    mockFetch(() =>
      Response.json(
        { error: 'Invalid credentials.' },
        { status: 401, headers: { 'X-Correlation-Id': 'srv-1' } },
      ),
    );
    const err = await api.get('/api/v1/x', { suppressSessionExpiry: true }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProblemDetailsError);
    expect((err as ProblemDetailsError).status).toBe(401);
    expect((err as ProblemDetailsError).problem.detail).toBe('Invalid credentials.');
    expect((err as ProblemDetailsError).correlationId).toBe('srv-1');
  });

  it('signals session expiry on 401 for protected calls only', async () => {
    let expired = 0;
    const off = onSessionExpired(() => (expired += 1));
    mockFetch(() => new Response(null, { status: 401 }));
    await api.get('/api/v1/x').catch(() => undefined);
    await api.get('/api/v1/x', { suppressSessionExpiry: true }).catch(() => undefined);
    off();
    expect(expired).toBe(1);
  });

  it('never replays a write after an antiforgery failure, and refreshes the token for the next one', async () => {
    let csrfCalls = 0;
    const calls = mockFetch((url, init) => {
      if (url.endsWith('/auth/csrf')) {
        csrfCalls += 1;
        return Response.json({ headerName: 'X-XSRF-TOKEN', requestToken: `tok-${csrfCalls}` });
      }
      if (init.method === 'POST' && csrfCalls === 1)
        return Response.json({ title: 'Antiforgery token validation failed', status: 400 }, { status: 400 });
      return Response.json({ ok: true });
    });
    await expect(api.post('/api/v1/x', {})).rejects.toBeInstanceOf(ProblemDetailsError);
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1);
    await api.post('/api/v1/x', {});
    const posts = calls.filter((c) => c.init.method === 'POST');
    expect(new Headers(posts[1]!.init.headers).get('X-XSRF-TOKEN')).toBe('tok-2');
  });

  it('treats an unreadable success body as an error and a failed fetch as NetworkError', async () => {
    mockFetch(() => new Response('<html>', { status: 200 }));
    await expect(api.get('/api/v1/x')).rejects.toBeInstanceOf(ProblemDetailsError);
    setFetchForTests((async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch);
    await expect(api.get('/api/v1/x')).rejects.toBeInstanceOf(NetworkError);
  });
});
