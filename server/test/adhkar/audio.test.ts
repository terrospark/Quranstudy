import { describe, expect, it } from 'vitest';
import { adhkarAudioManifest } from '../../src/adhkar/audio.js';
import { ADHKAR_AUDIO_IDS } from '../../src/adhkar/audioIds.js';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';

describe('adhkarAudioManifest', () => {
  it('offers nothing until the recordings have a home', () => {
    expect(adhkarAudioManifest(undefined)).toEqual({ baseUrl: null, ids: [] });
    expect(adhkarAudioManifest(null)).toEqual({ baseUrl: null, ids: [] });
    expect(adhkarAudioManifest('')).toEqual({ baseUrl: null, ids: [] });
  });

  it('drops trailing slashes from the folder', () => {
    expect(adhkarAudioManifest('https://cdn.example.org/hisn/ar//', [3, 1])).toEqual({
      baseUrl: 'https://cdn.example.org/hisn/ar',
      ids: [3, 1],
    });
  });

  it('lists each recorded dhikr once, as positive whole numbers', () => {
    expect(ADHKAR_AUDIO_IDS.length).toBeGreaterThan(200);
    expect(new Set(ADHKAR_AUDIO_IDS).size).toBe(ADHKAR_AUDIO_IDS.length);
    expect(ADHKAR_AUDIO_IDS.every((id) => Number.isInteger(id) && id > 0)).toBe(true);
  });
});

describe('GET /v1/adhkar/audio', () => {
  it('says there is no audio when no folder is configured', async () => {
    const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), content: null });
    const res = await app.inject({ url: '/v1/adhkar/audio' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ base_url: null, ids: [] });
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    await app.close();
  });

  it('gives the folder and the recorded ids, with no sign-in', async () => {
    const config = loadConfig({ NODE_ENV: 'test', ADHKAR_AUDIO_BASE_URL: 'https://cdn.example.org/hisn/' });
    const app = await buildApp({ config, content: null });
    const res = await app.inject({ url: '/v1/adhkar/audio' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ base_url: 'https://cdn.example.org/hisn', ids: [...ADHKAR_AUDIO_IDS] });
    await app.close();
  });
});

describe('ADHKAR_AUDIO_BASE_URL', () => {
  it('must be https', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', ADHKAR_AUDIO_BASE_URL: 'http://cdn.example.org/hisn' })).toThrow();
    expect(() => loadConfig({ NODE_ENV: 'test', ADHKAR_AUDIO_BASE_URL: 'not a url' })).toThrow();
    expect(loadConfig({ NODE_ENV: 'test', ADHKAR_AUDIO_BASE_URL: '' }).ADHKAR_AUDIO_BASE_URL).toBeUndefined();
  });
});
