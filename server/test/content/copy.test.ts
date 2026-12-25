import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createContentCopy, createContentDeps } from '../../src/content/index.js';
import { ContentCopy } from '../../src/content/local/contentCopy.js';
import type { Db } from '../../src/db/db.js';
import { SYNCED } from '../../src/qf/sync/resources.js';
import { QfSyncClient } from '../../src/qf/sync/syncClient.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';
import { fakeQf, MemorySyncStore, syncAnswer } from '../helpers/fakeSync.js';

const ENV = {
  NODE_ENV: 'test',
  QF_CLIENT_ID: 'cid',
  QF_CLIENT_SECRET: 'secret',
  QF_OAUTH_BASE_URL: 'https://oauth.test',
  QF_CONTENT_BASE_URL: 'https://api.test/content/api/v4',
};

const HOUR = 60 * 60_000;

async function setup({
  synced = true,
  changes = () => json({}, 403),
}: { synced?: boolean; changes?: () => Response } = {}) {
  const upstream = { down: false };
  const live = createFakeFetch((req) => {
    if (req.url.endsWith('/oauth2/token')) return json({ access_token: 't', expires_in: 3600 });
    return upstream.down ? json({}, 503) : json({ verses: [], from: 'live' });
  });
  const config = loadConfig(ENV);
  const content = createContentDeps(config, live.fetch)!;
  const clock = { now: Date.UTC(2026, 11, 25) };
  const store = new MemorySyncStore();
  content.copy = new ContentCopy({
    client: new QfSyncClient({
      baseUrl: ENV.QF_CONTENT_BASE_URL,
      tokens: { clientId: 'cid', getToken: async () => 't', invalidate: () => undefined },
      fetch: fakeQf(changes).fetch,
    }),
    store,
    resources: SYNCED,
    now: () => clock.now,
  });
  if (synced) await content.copy.refresh();
  const app = await buildApp({ config, content });
  const liveCalls = () => live.calls.filter((c) => !c.url.endsWith('/oauth2/token')).length;
  return { app, clock, liveCalls, copy: content.copy, store, upstream };
}

describe('verses from the server’s own copy', () => {
  it('answers a page, says it is synced, and asks nobody', async () => {
    const { app, liveCalls } = await setup();
    const res = await app.inject('/v1/content/pages/1/verses?translations=115,20&per_page=50');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toMatch(/^public, max-age=\d+$/);
    const body = res.json();
    expect(body.synced).toBe(true);
    expect(body.pagination).toMatchObject({ next_page: null, total_pages: 1, total_records: 2 });
    expect(body.verses[0]).toMatchObject({
      verse_key: '1:1',
      page_number: 1,
      translations: [
        { resource_id: 115, text: 'translation 115 of 1' },
        { resource_id: 20, text: 'translation 20 of 1', resource_name: 'Saheeh International' },
      ],
    });
    expect(body.verses[0].words[0]).toMatchObject({
      code_v2: 'print 1 word 1',
      text_uthmani: 'print 4 word 1',
      text: 'print 1 word 1',
      audio_url: 'https://verses.quran.com/wbw/001_001_001.mp3',
    });
    expect(body.verses[0].words[1].audio_url).toBeNull();
    expect(liveCalls()).toBe(0);
  });

  it('answers a page of the IndoPak print and a single ayah', async () => {
    const { app, liveCalls } = await setup();
    const page = (await app.inject('/v1/content/pages/1/verses?mushaf=7')).json();
    expect(page.verses[0].words[0]).toMatchObject({
      text: 'print 7 word 1',
      code_v2: 'print 1 word 1',
    });
    const one = (await app.inject('/v1/content/verses/1:2?translations=20')).json();
    expect(one).toMatchObject({ synced: true, verse: { verse_key: '1:2' } });
    expect(liveCalls()).toBe(0);
  });

  it.each([
    ['another language', '/v1/content/pages/1/verses?language=ur'],
    ['a translation it does not keep', '/v1/content/pages/1/verses?translations=131'],
    ['an ayah it lacks', '/v1/content/verses/2:255'],
    ['a surah it holds only part of', '/v1/content/chapters/1/verses'],
  ])('reads %s live, without calling it synced', async (_, url) => {
    const { app, liveCalls } = await setup();
    const res = await app.inject(url);
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('synced');
    expect(liveCalls()).toBe(1);
  });

  it('reads live once the copy is 7 days old and Quran Foundation refuses', async () => {
    const { app, clock, copy, liveCalls } = await setup();
    clock.now += 7 * 24 * 60 * 60_000;
    await copy.refresh();
    const res = await app.inject('/v1/content/pages/1/verses');
    expect(res.json().synced).toBeUndefined();
    expect(liveCalls()).toBe(1);
    expect((await app.inject('/health/content')).json().copy).toBe('expired');
  });

  it('calls text synced only while the copy is at most a day old', async () => {
    const { app, clock, liveCalls } = await setup();
    clock.now += 23 * HOUR;
    const recent = await app.inject('/v1/content/pages/1/verses');
    expect(recent.json().synced).toBe(true);
    // Nothing between here and the phone may keep it past the day either.
    const maxAge = Number(/max-age=(\d+)/.exec(String(recent.headers['cache-control']))![1]);
    expect(maxAge).toBeLessThanOrEqual(3600);
    clock.now += HOUR;
    const older = (await app.inject('/v1/content/pages/1/verses')).json();
    expect(older).toMatchObject({ from: 'live' });
    expect(older).not.toHaveProperty('synced');
    expect(liveCalls()).toBe(1);
  });

  it('lets an older copy stand in, unmarked, when the live API fails', async () => {
    const { app, clock, upstream } = await setup();
    clock.now += 3 * 24 * HOUR;
    upstream.down = true;
    const res = await app.inject('/v1/content/pages/1/verses');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json().verses[0].verse_key).toBe('1:1');
    expect(res.json()).not.toHaveProperty('synced');
  });

  it('never serves an ayah that lacks a word', async () => {
    const lost = {
      sequence: 100,
      type: 'ROW_DELETE',
      resource_group: 'quran_core',
      resource_id: 1,
      record_type: 'word',
      record_key: '1',
      snapshot_url: null,
      data: null,
    };
    const { app, clock, copy } = await setup({ changes: () => syncAnswer([lost], 'token-2') });
    clock.now += 24 * HOUR;
    expect((await copy.refresh())?.status).toBe('done');
    expect((await app.inject('/v1/content/verses/1:1')).json()).toMatchObject({ from: 'live' });
    expect((await app.inject('/v1/content/verses/1:2')).json().synced).toBe(true);
  });

  it('reads live when a stored block is damaged', async () => {
    const { app, copy, store } = await setup();
    for (const [key, b] of store.held) store.held.set(key, { ...b, body: Buffer.from('damaged') });
    // The server reads the blocks again only after a newer sync.
    for (const [filter, s] of store.states)
      store.states.set(filter, { ...s, lastSuccessAt: new Date(s.lastSuccessAt!.getTime() + 1) });
    await copy.load();
    const res = await app.inject('/v1/content/pages/1/verses');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ from: 'live' });
  });

  it('reports the state of the copy', async () => {
    expect((await (await setup()).app.inject('/health/content')).json()).toEqual({
      copy: 'fresh',
      synced_at: '2026-12-25T00:00:00.000Z',
    });
    const { app } = await setup({ synced: false });
    expect((await app.inject('/health/content')).json()).toEqual({
      copy: 'empty',
      synced_at: null,
    });
  });

  it('is off unless switched on, and needs a database', () => {
    const db = {} as Db;
    expect(createContentCopy(loadConfig(ENV), db)).toBeNull();
    const on = loadConfig({ ...ENV, QF_SYNC_ENABLED: 'true' });
    expect(createContentCopy(on, null)).toBeNull();
    expect(createContentCopy(on, db)).not.toBeNull();
  });
});
