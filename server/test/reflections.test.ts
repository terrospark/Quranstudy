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

const day = (offset: number) =>
  new Date(Date.UTC(2026, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
const keyOf = (r: { from: string; to: string }) => `${r.from}-${r.to}`;

describe('reflectionFor', () => {
  it('the list is long and every entry is a different reference', () => {
    expect(list.entries.length).toBeGreaterThanOrEqual(60);
    expect(new Set(list.entries.map((e) => `${e.from}-${e.to ?? e.from}`)).size).toBe(
      list.entries.length,
    );
  });

  it('is the same for everyone on a date', () => {
    expect(reflectionFor(list, '2026-03-14')).toEqual(
      reflectionFor(loadReflections(), '2026-03-14'),
    );
  });

  it('shows every entry exactly once in each cycle, in a different order each cycle', () => {
    const n = list.entries.length;
    const cycles = [-1, 0, 1, 2, 7].map((c) =>
      Array.from({ length: n }, (_, i) => keyOf(reflectionFor(list, day(c * n + i)))),
    );
    for (const seen of cycles) expect(new Set(seen).size).toBe(n);
    expect(new Set(cycles.map((c) => c.join('|'))).size).toBe(cycles.length);
    // Not the file order: it is shuffled.
    const fileOrder = list.entries.map((e) => `${e.from}-${e.to ?? e.from}`).join('|');
    expect(cycles.every((c) => c.join('|') !== fileOrder)).toBe(true);
  });

  it('never shows the same reflection two days running, across cycle seams too', () => {
    for (let i = -800; i < 1500; i++)
      expect(keyOf(reflectionFor(list, day(i)))).not.toBe(keyOf(reflectionFor(list, day(i + 1))));
  });

  it('works for a short list and a list of one', () => {
    const two = reflectionsSchema.parse(wrap([{ from: '1:1' }, { from: '1:2' }]));
    for (let i = -10; i < 30; i++)
      expect(reflectionFor(two, day(i))).not.toEqual(reflectionFor(two, day(i + 1)));
    const one = reflectionsSchema.parse(wrap([{ from: '1:1' }]));
    expect(reflectionFor(one, day(5))).toEqual({ from: '1:1', to: '1:1' });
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
    expect(res.json()).toEqual(reflectionFor(list, '2026-01-01'));
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect((await app.inject({ url: '/v1/reflection?date=bad' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/v1/reflection?date=2026-02-30' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/v1/reflection' })).statusCode).toBe(400);
    await app.close();
  });
});
