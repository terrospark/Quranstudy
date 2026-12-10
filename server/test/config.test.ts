import { describe, expect, it } from 'vitest';
import { loadConfig, MAX_CONTENT_CACHE_TTL_SECONDS } from '../src/config.js';

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    const c = loadConfig({});
    expect(c.CONTENT_CACHE_TTL_SECONDS).toBe(86400);
    expect(c.QF_SCOPE_MODE).toBe('legacy');
  });

  it('accepts a TTL of exactly 7 days', () => {
    const c = loadConfig({ CONTENT_CACHE_TTL_SECONDS: String(MAX_CONTENT_CACHE_TTL_SECONDS) });
    expect(c.CONTENT_CACHE_TTL_SECONDS).toBe(604800);
  });

  it('rejects a cache TTL longer than 7 days', () => {
    expect(() => loadConfig({ CONTENT_CACHE_TTL_SECONDS: '604801' })).toThrow(/7 days/);
  });

  it('treats empty strings as unset', () => {
    const c = loadConfig({ QF_CLIENT_ID: '', SUPABASE_URL: '' });
    expect(c.QF_CLIENT_ID).toBeUndefined();
    expect(c.SUPABASE_URL).toBeUndefined();
  });
});

describe('CORS_ORIGINS', () => {
  it('defaults to an empty list', () => {
    expect(loadConfig({}).CORS_ORIGINS).toEqual([]);
  });

  it('parses a comma-separated list, trimming and dropping empties', () => {
    const c = loadConfig({
      CORS_ORIGINS: ' https://jariya.example.org , ,http://localhost:8081,',
    });
    expect(c.CORS_ORIGINS).toEqual(['https://jariya.example.org', 'http://localhost:8081']);
  });

  it.each([
    'http://jariya.example.org',
    'https://jariya.example.org/',
    'https://jariya.example.org/app',
    '*',
    'null',
    'http://localhost',
    'http://127.0.0.1:8081',
    'jariya.example.org',
  ])('rejects %s', (origin) => {
    expect(() => loadConfig({ CORS_ORIGINS: origin })).toThrow(/CORS_ORIGINS/);
  });

  it('accepts https origins with a port', () => {
    expect(loadConfig({ CORS_ORIGINS: 'https://x.example:8443' }).CORS_ORIGINS).toEqual([
      'https://x.example:8443',
    ]);
  });
});
