/**
 * Runtime configuration (FE-INT-01 §4). The same build artifact runs in every environment:
 * the deployment provides `config.json` next to `index.html`. Nothing environment-specific is
 * compiled into the bundle and no secret is ever placed in this file.
 *
 *   { "apiBaseUrl": "https://aenix.flowb.io/", "environment": "<verified classification>" }
 */
export interface RuntimeConfig {
  /** Absolute API origin (HTTPS). Contract paths are resolved with `new URL(path, apiBaseUrl)`. */
  apiBaseUrl: string;
  /** Deployment classification as verified by the owner (e.g. "development", "production"). */
  environment: string;
}

export class RuntimeConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuntimeConfigError';
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Validate an untrusted config object. Throws RuntimeConfigError with a clear reason. */
export function parseRuntimeConfig(raw: unknown): RuntimeConfig {
  if (!raw || typeof raw !== 'object') throw new RuntimeConfigError('config.json is not a JSON object.');
  const r = raw as Record<string, unknown>;
  if (typeof r.apiBaseUrl !== 'string' || !r.apiBaseUrl.trim())
    throw new RuntimeConfigError('config.json: "apiBaseUrl" is required.');
  let url: URL;
  try {
    url = new URL(r.apiBaseUrl.trim());
  } catch {
    throw new RuntimeConfigError('config.json: "apiBaseUrl" must be an absolute URL.');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)))
    throw new RuntimeConfigError('config.json: "apiBaseUrl" must use HTTPS.');
  if (url.username || url.password || url.search || url.hash)
    throw new RuntimeConfigError(
      'config.json: "apiBaseUrl" must not contain credentials, a query or a fragment.',
    );
  if (typeof r.environment !== 'string' || !r.environment.trim())
    throw new RuntimeConfigError('config.json: "environment" is required.');
  // Normalise to a trailing slash so new URL(path, base) never drops the last segment.
  const base = url.toString().endsWith('/') ? url.toString() : `${url.toString()}/`;
  return { apiBaseUrl: base, environment: r.environment.trim() };
}

let current: RuntimeConfig | undefined;

/** Load and validate `config.json` from the app's base path. Called once before the app renders. */
export async function loadRuntimeConfig(fetchImpl: typeof fetch = fetch): Promise<RuntimeConfig> {
  const url = new URL(`${import.meta.env.BASE_URL}config.json`, window.location.origin);
  let res: Response;
  try {
    res = await fetchImpl(url, { cache: 'no-store', credentials: 'same-origin' });
  } catch {
    throw new RuntimeConfigError('config.json could not be loaded (network error).');
  }
  if (!res.ok) throw new RuntimeConfigError(`config.json could not be loaded (HTTP ${res.status}).`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new RuntimeConfigError('config.json is not valid JSON.');
  }
  current = parseRuntimeConfig(body);
  return current;
}

export function setRuntimeConfig(config: RuntimeConfig | undefined): void {
  current = config;
}

export function getRuntimeConfig(): RuntimeConfig {
  if (!current) throw new RuntimeConfigError('Runtime configuration has not been loaded.');
  return current;
}

/**
 * Origin the browser actually calls. In the Vite dev server the API is proxied same-origin
 * (cookies stay first-party), so requests go to the page origin; everywhere else they go to
 * the configured apiBaseUrl.
 */
export function effectiveApiBase(config: RuntimeConfig = getRuntimeConfig()): string {
  return import.meta.env.DEV ? `${window.location.origin}/` : config.apiBaseUrl;
}

/** True when the API is on another origin: the backend must then allow this origin (CORS) explicitly. */
export function isCrossOrigin(config: RuntimeConfig = getRuntimeConfig()): boolean {
  return new URL(effectiveApiBase(config)).origin !== window.location.origin;
}
