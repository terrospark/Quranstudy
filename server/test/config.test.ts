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

  it('has OpenRouter defaults and an optional key', () => {
    const c = loadConfig({ OPENROUTER_API_KEY: '' });
    expect(c.OPENROUTER_API_KEY).toBeUndefined();
    expect(c.OPENROUTER_BASE_URL).toBe('https://openrouter.ai/api/v1');
    expect(c.OPENROUTER_MODEL).toBe('anthropic/claude-sonnet-4.5');
    expect(c.OPENROUTER_FALLBACK_MODELS).toEqual(['google/gemini-2.5-pro', 'openai/gpt-4.1']);
    expect(c.OPENROUTER_DATA_COLLECTION).toBe('deny');
  });

  it('parses a comma-separated fallback list and allows an empty one', () => {
    expect(
      loadConfig({ OPENROUTER_FALLBACK_MODELS: ' a/b , c/d ,' }).OPENROUTER_FALLBACK_MODELS,
    ).toEqual(['a/b', 'c/d']);
    expect(loadConfig({ OPENROUTER_FALLBACK_MODELS: '' }).OPENROUTER_FALLBACK_MODELS).toEqual([]);
  });

  it('treats empty strings as unset', () => {
    const c = loadConfig({ QF_CLIENT_ID: '', SUPABASE_URL: '' });
    expect(c.QF_CLIENT_ID).toBeUndefined();
    expect(c.SUPABASE_URL).toBeUndefined();
  });
});
