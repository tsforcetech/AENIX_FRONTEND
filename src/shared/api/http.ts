import { effectiveApiBase } from '@/shared/config/runtime';
import { CORRELATION_HEADER, newCorrelationId } from './correlation';
import { NetworkError, ProblemDetailsError, toProblemDetails } from './problem-details';

/**
 * AENIX API transport (FE-INT-01 §6–7). The only place that calls `fetch` for the API:
 * - resolves canonical contract paths (`/api/v1/...`) against the runtime `apiBaseUrl`;
 * - sends the HttpOnly session cookie (`credentials: 'include'`); the SPA never reads it;
 * - adds the antiforgery header to every unsafe method (header name from the CSRF endpoint,
 *   `X-XSRF-TOKEN` in source) and never replays a write automatically;
 * - sends a GUID `X-Correlation-Id` and keeps the one the server returns for support;
 * - normalises every error body; an unreadable success body is an error, not empty data;
 * - reports 401 on protected calls so the session layer can return to sign-in.
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** JSON body (serialised as-is; undefined fields are dropped by JSON.stringify, null is kept). */
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
  /** Identity endpoints handle 401 themselves (wrong password, pending MFA): don't treat as expiry. */
  suppressSessionExpiry?: boolean;
  /** Extra request headers the source binds (e.g. portal party context). Never credentials. */
  headers?: Record<string, string>;
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  correlationId: string | undefined;
}

const UNSAFE = new Set<HttpMethod>(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_PATH = '/api/v1/identity/auth/csrf';

let fetchImpl: typeof fetch = (...args) => fetch(...args);
/** Test seam only. */
export function setFetchForTests(f: typeof fetch | undefined): void {
  fetchImpl = f ?? ((...args) => fetch(...args));
}

// ---------- CSRF ----------
interface CsrfToken {
  headerName: string;
  requestToken: string;
}
let csrf: CsrfToken | undefined;
let csrfPending: Promise<CsrfToken> | undefined;

/** Fetch a fresh antiforgery token (sets the aenix_csrf cookie). Call after every identity change. */
export async function refreshCsrf(signal?: AbortSignal): Promise<CsrfToken> {
  csrfPending = (async () => {
    const res = await send<{ headerName: string; requestToken: string }>(CSRF_PATH, { signal });
    if (!res.data?.headerName || !res.data?.requestToken)
      throw new ProblemDetailsError(
        { status: res.status, title: 'Invalid antiforgery response' },
        res.correlationId,
      );
    csrf = { headerName: res.data.headerName, requestToken: res.data.requestToken };
    return csrf;
  })();
  try {
    return await csrfPending;
  } finally {
    csrfPending = undefined;
  }
}

async function ensureCsrf(signal?: AbortSignal): Promise<CsrfToken> {
  if (csrf) return csrf;
  return csrfPending ?? refreshCsrf(signal);
}

/** Forget the antiforgery token (logout, user change). */
export function clearCsrf(): void {
  csrf = undefined;
}

// ---------- session expiry signal ----------
type ExpiryListener = () => void;
const expiryListeners = new Set<ExpiryListener>();
export function onSessionExpired(listener: ExpiryListener): () => void {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

// ---------- request ----------
export function resolveApiUrl(path: string, query?: ApiRequestOptions['query']): URL {
  if (!path.startsWith('/api/') && !path.startsWith('/health/'))
    throw new Error(`Not a contract path: ${path}`);
  // Relative join keeps a base sub-path (e.g. https://host/erp/) instead of /api/api/v1 or a dropped segment.
  const url = new URL(path.slice(1), effectiveApiBase());
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return url;
}

async function send<T>(path: string, options: ApiRequestOptions = {}): Promise<ApiResponse<T>> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ ...options.headers, Accept: 'application/json' });
  const correlationId = newCorrelationId();
  headers.set(CORRELATION_HEADER, correlationId);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (UNSAFE.has(method)) {
    const token = await ensureCsrf(options.signal);
    headers.set(token.headerName, token.requestToken);
  }
  let res: Response;
  try {
    res = await fetchImpl(resolveApiUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new NetworkError(correlationId);
  }
  const serverCorrelation = res.headers.get(CORRELATION_HEADER) ?? correlationId;
  const text = await res.text();
  let body: unknown = undefined;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
      if (res.ok)
        throw new ProblemDetailsError(
          { status: res.status, title: 'Unreadable response from the server' },
          serverCorrelation,
        );
    }
  }
  if (!res.ok) {
    const problem = toProblemDetails(res.status, body);
    if (res.status === 400 && /antiforgery/i.test(`${problem.title ?? ''} ${problem.detail ?? ''}`)) {
      // Token expired or rotated: fetch a new one for the NEXT action; never replay this write.
      clearCsrf();
    }
    if (res.status === 401 && !options.suppressSessionExpiry) expiryListeners.forEach((l) => l());
    throw new ProblemDetailsError(problem, serverCorrelation);
  }
  return { data: body as T, status: res.status, correlationId: serverCorrelation };
}

/** Typed API call. Callers pass the exact contract method + path and the source DTO type. */
export function apiRequest<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> {
  return send<T>(path, options);
}

export const api = {
  get: <T>(path: string, o?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    send<T>(path, { ...o, method: 'GET' }).then((r) => r.data),
  post: <T>(path: string, body?: unknown, o?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    send<T>(path, { ...o, method: 'POST', body }).then((r) => r.data),
  put: <T>(path: string, body?: unknown, o?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    send<T>(path, { ...o, method: 'PUT', body }).then((r) => r.data),
  delete: <T>(path: string, o?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    send<T>(path, { ...o, method: 'DELETE' }).then((r) => r.data),
};

// ---------- file responses (FE-INT-07-B) ----------
export interface ApiFile {
  blob: Blob;
  /** Content type sent by the server (lower-case, without parameters); '' when absent. */
  contentType: string;
  /** File name from Content-Disposition when the server exposes it (never used as a path). */
  fileName: string | undefined;
  correlationId: string | undefined;
}

/** File name from a Content-Disposition header (RFC 6266 `filename*` preferred). */
export function fileNameFromDisposition(header: string | null): string | undefined {
  if (!header) return undefined;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      /* fall back to the plain parameter */
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/.exec(header);
  const v = (plain?.[2] ?? plain?.[1])?.trim();
  return v || undefined;
}

/**
 * A file response (PDF, XLSX, CSV, image) read as a Blob with the server's content type. Same cookie,
 * antiforgery and correlation handling as JSON calls; error bodies are normalised as ProblemDetails.
 */
export async function apiFile(path: string, options: ApiRequestOptions = {}): Promise<ApiFile> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ ...options.headers, Accept: '*/*' });
  const correlationId = newCorrelationId();
  headers.set(CORRELATION_HEADER, correlationId);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (UNSAFE.has(method)) {
    const token = await ensureCsrf(options.signal);
    headers.set(token.headerName, token.requestToken);
  }
  let res: Response;
  try {
    res = await fetchImpl(resolveApiUrl(path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new NetworkError(correlationId);
  }
  const serverCorrelation = res.headers.get(CORRELATION_HEADER) ?? correlationId;
  if (!res.ok) {
    const text = await res.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = undefined;
    }
    const problem = toProblemDetails(res.status, body);
    if (res.status === 400 && /antiforgery/i.test(`${problem.title ?? ''} ${problem.detail ?? ''}`))
      clearCsrf();
    if (res.status === 401 && !options.suppressSessionExpiry) expiryListeners.forEach((l) => l());
    throw new ProblemDetailsError(problem, serverCorrelation);
  }
  const blob = await res.blob();
  const contentType = (res.headers.get('Content-Type') ?? blob.type ?? '')
    .split(';')[0]!
    .trim()
    .toLowerCase();
  return {
    blob,
    contentType,
    fileName: fileNameFromDisposition(res.headers.get('Content-Disposition')),
    correlationId: serverCorrelation,
  };
}

/**
 * Binary GET for file downloads (imports: error exports, original evidence). Thin wrapper over `apiFile`;
 * callers must sanitise the file name and supply a fallback.
 */
export async function getBlob(
  path: string,
  o: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<{ blob: Blob; fileName: string | undefined; contentType: string }> {
  const f = await apiFile(path, { ...o, method: 'GET' });
  return { blob: f.blob, fileName: f.fileName, contentType: f.contentType };
}

/** GET a file (portal download, CSV export) with optional source-bound headers. Thin wrapper over `apiFile`. */
export function apiDownload(
  path: string,
  options: Pick<ApiRequestOptions, 'query' | 'signal' | 'headers'> = {},
): Promise<ApiFile> {
  return apiFile(path, { ...options, method: 'GET' });
}
