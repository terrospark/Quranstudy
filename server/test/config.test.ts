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

  it('has local model defaults and leaves the feature off until a URL is set', () => {
    const c = loadConfig({ LLM_BASE_URL: '' });
    expect(c.LLM_BASE_URL).toBeUndefined();
    expect(c.LLM_MODEL).toBe('qwen2.5:7b-instruct');
    expect(c.LLM_API_KEY).toBeUndefined();
    expect(c.LLM_TIMEOUT_MS).toBe(60000);
    expect(loadConfig({ LLM_BASE_URL: 'http://127.0.0.1:11434/v1' }).LLM_BASE_URL).toBe(
      'http://127.0.0.1:11434/v1',
    );
  });

  it('treats empty strings as unset', () => {
    const c = loadConfig({ QF_CLIENT_ID: '', SUPABASE_URL: '' });
    expect(c.QF_CLIENT_ID).toBeUndefined();
    expect(c.SUPABASE_URL).toBeUndefined();
  });
});
