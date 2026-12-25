import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createMosqueFinder, MosquesUnavailable } from '../../src/mosques/overpass.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

const DAY = 24 * 60 * 60 * 1000;
const node = (id: number, lat: number, lon: number, tags: Record<string, string> = {}) => ({
  type: 'node',
  id,
  lat,
  lon,
  tags: { amenity: 'place_of_worship', religion: 'muslim', ...tags },
});
const queryOf = (body: string | undefined) => new URLSearchParams(body).get('data') ?? '';

function setup(handler: Parameters<typeof createFakeFetch>[0], urls = ['https://one.example/api']) {
  const fake = createFakeFetch(handler);
  const clock = { now: 1_000_000 };
  const failures: string[] = [];
  const finder = createMosqueFinder({
    urls,
    userAgent: 'test/1.0',
    fetch: fake.fetch,
    now: () => clock.now,
    onFailure: (reason) => failures.push(reason),
  });
  return { finder, calls: fake.calls, clock, failures };
}

describe('mosque finder', () => {
  it('asks the map about the middle of the square, never the place sent', async () => {
    const { finder, calls } = setup(() => json({ elements: [node(1, 51.53, -0.12)] }));
    await finder.near(51.53, -0.12);
    expect(calls).toHaveLength(1);
    expect(queryOf(calls[0]!.body)).toContain('(around:20000,51.5,-0.1)');
    expect(calls[0]!.body).not.toMatch(/51\.53|0\.12/);
    expect(calls[0]!.headers['user-agent']).toBe('test/1.0');
  });

  it('gives the nearest first, with names and addresses as the map has them', async () => {
    const { finder } = setup(() =>
      json({
        elements: [
          node(1, 51.6, -0.1, { name: 'Far' }),
          {
            type: 'way',
            id: 2,
            center: { lat: 51.51, lon: -0.1 },
            tags: {
              name: 'Near',
              'addr:housenumber': '5',
              'addr:street': 'High Road',
              'addr:city': 'London',
            },
          },
          node(3, 51.52, -0.1),
          { type: 'way', id: 4, tags: { name: 'No place' } },
        ],
      }),
    );
    expect(await finder.near(51.5, -0.1)).toEqual([
      { id: 'way/2', name: 'Near', address: '5 High Road, London', lat: 51.51, lon: -0.1 },
      { id: 'node/3', name: null, address: null, lat: 51.52, lon: -0.1 },
      { id: 'node/1', name: 'Far', address: null, lat: 51.6, lon: -0.1 },
    ]);
  });

  it('shows a mosque drawn twice once, and keeps the drawing with a name', async () => {
    const { finder } = setup(() =>
      json({
        elements: [
          node(1, 51.5001, -0.1),
          node(2, 51.5003, -0.1, { name: 'Central' }),
          node(3, 51.5012, -0.1, { name: 'Central' }),
          node(4, 51.5005, -0.1, { name: 'Other' }),
        ],
      }),
    );
    expect((await finder.near(51.5, -0.1)).map((m) => m.id)).toEqual(['node/2', 'node/4']);
  });

  it('looks further when the nearest could be outside the first search', async () => {
    const { finder, calls } = setup((req) =>
      json({
        elements: queryOf(req.body).includes('around:60000')
          ? [node(1, 10.15, 5), node(2, 9.88, 5)]
          : [node(1, 10.15, 5)],
      }),
    );
    // 10.03 to 10.15 is 13 km: past what the first search is sure of.
    expect((await finder.near(10.03, 5)).map((m) => m.id)).toEqual(['node/1', 'node/2']);
    expect(calls).toHaveLength(2);
  });

  it('shows what it found when only the wider search fails, and other places still work', async () => {
    const { finder, calls } = setup((req) =>
      queryOf(req.body).includes('around:60000')
        ? new Response('busy', { status: 504 })
        : json({ elements: [node(1, 10.15, 5), node(2, 51.5, -0.1)] }),
    );
    expect((await finder.near(10.0, 5)).map((m) => m.id)).toEqual(['node/1', 'node/2']);
    expect(await finder.near(51.5, -0.1)).not.toHaveLength(0);
    expect(calls).toHaveLength(3);
  });

  it('fails, rather than say none, when nothing is near and the wider search fails', async () => {
    const { finder } = setup((req) =>
      queryOf(req.body).includes('around:60000')
        ? new Response('busy', { status: 504 })
        : json({ elements: [] }),
    );
    await expect(finder.near(10.0, 5)).rejects.toBeInstanceOf(MosquesUnavailable);
  });

  it('answers from what it saved, shares one search, and refreshes after a week', async () => {
    const { finder, calls, clock } = setup(() => json({ elements: [node(1, 51.5, -0.1)] }));
    await Promise.all([finder.near(51.5, -0.1), finder.near(51.52, -0.11)]);
    await finder.near(51.49, -0.09);
    expect(calls).toHaveLength(1);
    clock.now += 7 * DAY;
    await finder.near(51.5, -0.1);
    expect(calls).toHaveLength(2);
  });

  it('holds no list past 30 days, even one nobody asks for again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      let down = false;
      const { finder, clock } = setup(() =>
        down ? json({}, 504) : json({ elements: [node(1, 51.5, -0.1)] }),
      );
      await finder.near(51.5, -0.1);
      down = true;
      clock.now += 30 * DAY - 30 * 60 * 1000;
      vi.advanceTimersByTime(60 * 60 * 1000);
      await expect(finder.near(51.5, -0.1)).rejects.toThrow(MosquesUnavailable);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses an old answer for up to 30 days when the map is down, then says so', async () => {
    let down = false;
    const { finder, clock } = setup(() =>
      down ? new Response('busy', { status: 504 }) : json({ elements: [node(1, 51.5, -0.1)] }),
    );
    await finder.near(51.5, -0.1);
    down = true;
    clock.now += 29 * DAY;
    expect(await finder.near(51.5, -0.1)).toHaveLength(1);
    clock.now += 2 * DAY;
    await expect(finder.near(51.5, -0.1)).rejects.toBeInstanceOf(MosquesUnavailable);
  });

  it('treats half an answer as a failure, not as an empty area', async () => {
    const { finder, failures } = setup(() =>
      json({ elements: [], remark: 'runtime error: Query timed out' }),
    );
    await expect(finder.near(51.5, -0.1)).rejects.toBeInstanceOf(MosquesUnavailable);
    expect(failures.join()).not.toMatch(/51\.5/);
  });

  it('goes to the next server, and leaves the one that refused alone for a minute', async () => {
    const { finder, calls, clock } = setup(
      (req) =>
        req.url.includes('one')
          ? new Response('busy', { status: 429 })
          : json({ elements: [node(1, 51.5, -0.1), node(2, 40.5, 3.1), node(3, 30.5, 3.1)] }),
      ['https://one.example/api', 'https://two.example/api'],
    );
    const hosts = () => calls.map((c) => new URL(c.url).host[0]).join('');
    await finder.near(51.5, -0.1);
    await finder.near(40.5, 3.1);
    expect(hosts()).toBe('ott');
    clock.now += 61_000;
    await finder.near(30.5, 3.1);
    expect(hosts()).toBe('ottot');
  });

  it('never asks more than two questions at once', async () => {
    let open = 0;
    let most = 0;
    const { finder } = setup(async () => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 5));
      open -= 1;
      return json({ elements: Array.from({ length: 6 }, (_, i) => node(i, 10 + i, 5)) });
    });
    await Promise.all(Array.from({ length: 6 }, (_, i) => finder.near(10 + i, 5)));
    expect(most).toBe(2);
  });
});

describe('POST /v1/mosques/nearby', () => {
  const app = (near = async () => [] as never[]) =>
    buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      content: null,
      mosques: { near },
    });
  const post = async (a: Awaited<ReturnType<typeof app>>, payload: object) =>
    a.inject({ method: 'POST', url: '/v1/mosques/nearby', payload });

  it('answers without a sign-in and is never cached', async () => {
    const a = await app();
    const r = await post(a, { lat: 51.53, lon: -0.12 });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ mosques: [] });
    expect(r.headers['cache-control']).toBe('no-store');
    await a.close();
  });

  it('refuses an exact place, and anything sent besides the place', async () => {
    const a = await app();
    for (const bad of [
      { lat: 51.5312, lon: -0.12 },
      { lat: 91, lon: 0 },
      { lat: 51.5 },
      { lat: 51.5, lon: 0, learner: 'x' },
    ])
      expect((await post(a, bad)).statusCode).toBe(400);
    await a.close();
  });

  it('says when the map is not answering', async () => {
    const a = await app(async () => {
      throw new MosquesUnavailable('down');
    });
    const r = await post(a, { lat: 1, lon: 1 });
    expect(r.statusCode).toBe(503);
    expect(r.json().error.code).toBe('mosques_unavailable');
    await a.close();
  });

  it('has its own small limit', async () => {
    const a = await app();
    const codes = [];
    for (let i = 0; i < 21; i++) codes.push((await post(a, { lat: 1, lon: 1 })).statusCode);
    expect(codes.filter((c) => c === 429)).toHaveLength(1);
    await a.close();
  });
});
