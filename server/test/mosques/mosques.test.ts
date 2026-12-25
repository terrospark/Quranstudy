import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createCallerLimit, TooManySearches } from '../../src/mosques/callers.js';
import {
  createMosqueFinder,
  MosquesUnavailable,
  type MosqueFinder,
} from '../../src/mosques/finder.js';
import { geoapifySource } from '../../src/mosques/geoapify.js';
import { overpassSource } from '../../src/mosques/overpass.js';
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
    sources: urls.map((url) => overpassSource({ url, userAgent: 'test/1.0', fetch: fake.fetch })),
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
    expect((await finder.near(51.5, -0.1)).mosques).toEqual([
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
    expect((await finder.near(51.5, -0.1)).mosques.map((m) => m.id)).toEqual(['node/2', 'node/4']);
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
    expect((await finder.near(10.03, 5)).mosques.map((m) => m.id)).toEqual(['node/1', 'node/2']);
    expect(calls).toHaveLength(2);
  });

  it('shows what it found when only the wider search fails, and other places still work', async () => {
    const { finder, calls } = setup((req) =>
      queryOf(req.body).includes('around:60000')
        ? new Response('busy', { status: 504 })
        : json({ elements: [node(1, 10.15, 5), node(2, 51.5, -0.1)] }),
    );
    expect((await finder.near(10.0, 5)).mosques.map((m) => m.id)).toEqual(['node/1', 'node/2']);
    expect((await finder.near(51.5, -0.1)).mosques).not.toHaveLength(0);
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
    expect((await finder.near(51.5, -0.1)).mosques).toHaveLength(1);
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

describe('Geoapify', () => {
  const feature = (id: string, lat: number, lon: number, properties: object = {}) => ({
    type: 'Feature',
    properties: { place_id: id, lat, lon, ...properties },
  });
  const both = (handler: Parameters<typeof createFakeFetch>[0]) => {
    const fake = createFakeFetch(handler);
    const failures: string[] = [];
    const finder = createMosqueFinder({
      sources: [
        geoapifySource({ key: 'secret-key', fetch: fake.fetch }),
        overpassSource({ url: 'https://one.example/api', userAgent: 't', fetch: fake.fetch }),
      ],
      onFailure: (reason) => failures.push(reason),
    });
    return { finder, calls: fake.calls, failures };
  };

  it('is asked first, about the middle of the square, with the key in a header', async () => {
    const { finder, calls } = both(() =>
      json({
        features: [
          feature('a', 51.51, -0.1, {
            name: 'Near',
            housenumber: '5',
            street: 'High Road',
            city: 'London',
          }),
          feature('b', 51.52, -0.1, { address_line1: 'High Road' }),
        ],
      }),
    );
    expect(await finder.near(51.53, -0.12)).toEqual({
      credit: 'geoapify',
      mosques: [
        { id: 'b', name: null, address: null, lat: 51.52, lon: -0.1 },
        { id: 'a', name: 'Near', address: '5 High Road, London', lat: 51.51, lon: -0.1 },
      ],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).not.toContain('secret-key');
    expect(calls[0]!.redirect).toBe('error');
    expect(calls[0]!.headers['x-api-key']).toBe('secret-key');
    expect(JSON.parse(calls[0]!.body!)).toMatchObject({
      filter: { type: 'circle', lon: -0.1, lat: 51.5, radius: 20000 },
      bias: { type: 'proximity', lon: -0.1, lat: 51.5 },
    });
  });

  it('asks for more where mosques are many, until the whole square is covered', async () => {
    const { finder, calls } = both((req) => {
      const { offset, limit } = JSON.parse(req.body!) as { offset: number; limit: number };
      expect(limit).toBe(100);
      const north = offset < 200 ? 0.03 : 0.1; // 3 km, then 11 km
      return json({
        features: Array.from({ length: 100 }, (_, i) =>
          feature(`${offset + i}`, 41 + north, 29 + i / 100_000, { name: `${offset + i}` }),
        ),
      });
    });
    await finder.near(41, 29);
    // The nearest alone, then five side by side, and no third round.
    expect(calls.map((c) => (JSON.parse(c.body!) as { offset: number }).offset)).toEqual([
      0, 100, 200, 300, 400, 500,
    ]);
  });

  it('asks once where the first answer already covers the square', async () => {
    const { finder, calls } = both(() =>
      json({
        features: Array.from({ length: 100 }, (_, i) => feature(`${i}`, 41 + i / 1000, 29)),
      }),
    );
    await finder.near(41, 29);
    expect(calls).toHaveLength(1);
  });

  it('does not wait for pages it no longer needs, even when they fail', async () => {
    const { finder, failures } = both((req) => {
      const { offset } = JSON.parse(req.body!) as { offset: number };
      if (offset > 100) return new Response('too many', { status: 429 });
      return json({
        features: Array.from({ length: offset === 0 ? 100 : 3 }, (_, i) =>
          feature(`${offset + i}`, 41.01, 29 + i / 1000),
        ),
      });
    });
    const { credit, mosques } = await finder.near(41, 29);
    expect(credit).toBe('geoapify');
    expect(mosques).toHaveLength(50);
    expect(failures).toEqual([]);
  });

  it('stops at its daily credits, uses OpenStreetMap, and starts again the next day', async () => {
    let now = 100 * DAY;
    let asked = 0;
    const source = geoapifySource({
      key: 'k',
      now: () => now,
      fetch: createFakeFetch(() => {
        asked += 1;
        // A full page that covers the square: 5 credits.
        return json({
          features: Array.from({ length: 100 }, (_, i) => feature(`${i}`, 41 + i / 500, 29)),
        });
      }).fetch,
    });
    const search = () => source.search(41, 29, 20, new AbortController().signal);
    for (let i = 0; i < 500; i++) await search();
    await expect(search()).rejects.toMatchObject({ name: 'DailyCreditsUsed' });
    expect(asked).toBe(500);
    now += DAY;
    await expect(search()).resolves.toHaveLength(100);
  });

  it('counts a page by the places in it', async () => {
    const source = geoapifySource({
      key: 'k',
      now: () => 0,
      fetch: createFakeFetch(() => json({ features: [feature('a', 41, 29)] })).fetch,
    });
    // One credit each: far past the 500 full pages a day allows.
    for (let i = 0; i < 600; i++) await source.search(41, 29, 20, new AbortController().signal);
  });

  it('gives way to OpenStreetMap when it refuses, and never writes the key or the place', async () => {
    const { finder, failures } = both((req) =>
      req.url.includes('geoapify')
        ? new Response('over the limit', { status: 429 })
        : json({ elements: [node(1, 51.5, -0.1)] }),
    );
    expect((await finder.near(51.5, -0.1)).credit).toBeNull();
    expect(failures).toEqual(['api.geoapify.com: status 429']);
  });
});

describe('new searches from one address', () => {
  it('allows ten an hour, and never more than three at once', () => {
    let now = 0;
    const callers = createCallerLimit(() => now);
    const over = [1, 2, 3].map(() => callers.begin('1.2.3.4'));
    expect(() => callers.begin('1.2.3.4')).toThrow(TooManySearches);
    expect(() => callers.begin('1.2.3.5')).not.toThrow();
    over.forEach((end) => end());
    for (let i = 3; i < 10; i++) callers.begin('1.2.3.4')();
    expect(() => callers.begin('1.2.3.4')).toThrow(TooManySearches);
    now += 60 * 60 * 1000;
    expect(() => callers.begin('1.2.3.4')).not.toThrow();
  });

  it('frees a search that ends after the hour has turned', () => {
    let now = 0;
    const callers = createCallerLimit(() => now);
    const over = [1, 2, 3].map(() => callers.begin('1.2.3.4'));
    now += 60 * 60 * 1000;
    expect(() => callers.begin('1.2.3.4')).toThrow(TooManySearches);
    over.forEach((end) => end());
    expect(() => callers.begin('1.2.3.4')).not.toThrow();
  });

  it('counts one IPv6 network as one address', () => {
    const callers = createCallerLimit();
    for (let i = 1; i <= 10; i++) callers.begin(`2001:db8::${i}`)();
    expect(() => callers.begin('2001:db8:0:0:9::1')).toThrow(TooManySearches);
    expect(() => callers.begin('2001:db8:0:1::1')).not.toThrow();
  });

  it('does not count an area already saved, and gives an old list when refused', async () => {
    const { finder, clock } = setup(() => json({ elements: [node(1, 51.5, -0.1)] }));
    let begun = 0;
    let ended = 0;
    const begin = () => {
      begun += 1;
      return () => (ended += 1);
    };
    await finder.near(51.5, -0.1, begin);
    await finder.near(51.52, -0.11, begin);
    expect([begun, ended]).toEqual([1, 1]);
    clock.now += 8 * DAY;
    const refuse = () => {
      throw new TooManySearches('no');
    };
    expect((await finder.near(51.5, -0.1, refuse)).mosques).toHaveLength(1);
    await expect(finder.near(10, 5, refuse)).rejects.toBeInstanceOf(TooManySearches);
  });
});

describe('POST /v1/mosques/nearby', () => {
  const app = (near: MosqueFinder['near'] = async () => ({ mosques: [], credit: null })) =>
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
    expect(r.json()).toEqual({ mosques: [], credit: null });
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

  it('refuses an address that keeps asking about new areas', async () => {
    const a = await app(async (_lat, _lon, begin) => {
      begin?.()();
      return { mosques: [], credit: null };
    });
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await post(a, { lat: i, lon: 1 })).statusCode);
    expect(codes).toEqual([...Array<number>(10).fill(200), 429]);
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
