import { describe, expect, it } from 'vitest';
import { parseRuntimeConfig, RuntimeConfigError } from './runtime';

describe('parseRuntimeConfig', () => {
  it('accepts an HTTPS origin and normalises the trailing slash', () => {
    expect(parseRuntimeConfig({ apiBaseUrl: 'https://aenix.flowb.io', environment: 'development' })).toEqual({
      apiBaseUrl: 'https://aenix.flowb.io/',
      environment: 'development',
    });
  });
  it('allows plain HTTP only for localhost', () => {
    expect(parseRuntimeConfig({ apiBaseUrl: 'http://localhost:7001/', environment: 'dev' }).apiBaseUrl).toBe(
      'http://localhost:7001/',
    );
    expect(() => parseRuntimeConfig({ apiBaseUrl: 'http://aenix.flowb.io/', environment: 'x' })).toThrow(
      /HTTPS/,
    );
  });
  it('rejects missing, relative or credential-bearing URLs and missing environment', () => {
    expect(() => parseRuntimeConfig(null)).toThrow(RuntimeConfigError);
    expect(() => parseRuntimeConfig({ environment: 'x' })).toThrow(/apiBaseUrl/);
    expect(() => parseRuntimeConfig({ apiBaseUrl: '/api', environment: 'x' })).toThrow(/absolute/);
    expect(() => parseRuntimeConfig({ apiBaseUrl: 'https://u:p@h.io/', environment: 'x' })).toThrow(
      /credentials/,
    );
    expect(() => parseRuntimeConfig({ apiBaseUrl: 'https://h.io/' })).toThrow(/environment/);
  });
});
