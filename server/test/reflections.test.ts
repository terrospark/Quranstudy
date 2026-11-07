import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import {
  loadReflections,
  reflectionsSchema,
  reflectionFor,
} from '../src/reflections/reflections.js';

const list = loadReflections();
const wrap = (entries: unknown[]) => ({ version: 1, entries });

describe('reflectionFor', () => {
  it('maps dates to entries by whole days since 2026-01-01', () => {
    expect(list.entries).toHaveLength(5);
    expect(reflectionFor(list, '2026-01-01')).toEqual({ from: '73:4', to: '73:4' });
    expect(reflectionFor(list, '2026-01-02')).toEqual({ from: '94:5', to: '94:6' });
    expect(reflectionFor(list, '2026-01-06')).toEqual({ from: '73:4', to: '73:4' });
    expect(reflectionFor(list, '2025-12-31')).toEqual({ from: '20:114', to: '20:114' });
  });
});

describe('reflections schema', () => {
  it('rejects invalid ranges', () => {
    expect(reflectionsSchema.safeParse(wrap([{ from: '94:6', to: '94:5' }])).success).toBe(false);
    expect(reflectionsSchema.safeParse(wrap([{ from: '2:1', to: '3:1' }])).success).toBe(false);
    expect(reflectionsSchema.safeParse(wrap([{ from: '2:1', to: '2:6' }])).success).toBe(false);
    expect(reflectionsSchema.safeParse(wrap([{ from: '2:1', to: '2:5' }])).success).toBe(true);
    expect(reflectionsSchema.safeParse(wrap([])).success).toBe(false);
    expect(reflectionsSchema.safeParse(wrap([{ from: '2-1' }])).success).toBe(false);
  });
});

describe('GET /v1/reflection', () => {
  it('serves the reflection for a date', async () => {
    const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }), content: null });
    const res = await app.inject({ url: '/v1/reflection?date=2026-01-01' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ from: '73:4', to: '73:4' });
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect((await app.inject({ url: '/v1/reflection?date=bad' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/v1/reflection?date=2026-02-30' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/v1/reflection' })).statusCode).toBe(400);
    await app.close();
  });
});
