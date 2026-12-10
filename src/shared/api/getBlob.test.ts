import { setRuntimeConfig } from '@/shared/config/runtime';
import { getBlob, setFetchForTests } from './http';
import { ProblemDetailsError } from './problem-details';

beforeEach(() => setRuntimeConfig({ apiBaseUrl: 'https://aenix.example/', environment: 'test' }));
afterEach(() => setFetchForTests(undefined));

describe('getBlob (file downloads)', () => {
  it('returns the body with its content type and the server file name, with cookies and no CSRF', async () => {
    let init: RequestInit | undefined;
    let url = '';
    setFetchForTests((async (u: RequestInfo | URL, i?: RequestInit) => {
      url = String(u);
      init = i;
      return new Response('Row,Error\n2,Bad', {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="x.csv"; filename*=UTF-8\'\'import%20errors.csv',
        },
      });
    }) as typeof fetch);
    const r = await getBlob('/api/v1/imports/batches/b1/errors/export', { query: { format: 'CSV' } });
    expect(url).toMatch(/\/api\/v1\/imports\/batches\/b1\/errors\/export\?format=CSV$/);
    expect(init?.credentials).toBe('include');
    expect(new Headers(init?.headers).has('X-XSRF-TOKEN')).toBe(false);
    expect(r.contentType).toBe('text/csv');
    expect(r.fileName).toBe('import errors.csv');
    expect(await r.blob.text()).toBe('Row,Error\n2,Bad');
  });

  it('turns an error response into ProblemDetails', async () => {
    setFetchForTests((async () =>
      Response.json({ title: 'Forbidden', status: 403 }, { status: 403 })) as typeof fetch);
    await expect(getBlob('/api/v1/imports/batches/b1/evidence')).rejects.toBeInstanceOf(ProblemDetailsError);
  });
});
