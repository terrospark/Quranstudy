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
