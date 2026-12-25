import { describe, expect, it } from 'vitest';
import { ContentCopy, copyStatus, MOST_AGE_MS } from '../../../src/content/local/contentCopy.js';
import { resourcesFilter, SYNCED, verseIdOf } from '../../../src/qf/sync/resources.js';
import { QfSyncClient } from '../../../src/qf/sync/syncClient.js';
import { json } from '../../helpers/fakeFetch.js';
import { allCreated, fakeQf, MemorySyncStore, syncAnswer } from '../../helpers/fakeSync.js';

const START = Date.UTC(2026, 11, 25);
const DAY = 24 * 60 * 60_000;

function setup(changes?: (url: URL) => Response) {
  const qf = fakeQf(changes);
  const clock = { now: START };
  const store = new MemorySyncStore();
  const client = new QfSyncClient({
    baseUrl: 'https://api.test/content/api/v4',
    tokens: { clientId: 'cid', getToken: async () => 't', invalidate: () => undefined },
    fetch: qf.fetch,
  });
  const copy = new ContentCopy({ client, store, resources: SYNCED, now: () => clock.now });
  const verse = async (key: string) =>
    (await copy.content.byKey(key, { translations: [20], mushaf: 1 })).verse as {
      text_uthmani: string;
      translations: { text: string }[];
      words: { code_v2: string }[];
    };
  return { copy, store, clock, verse, calls: qf.calls };
}

const row = (change: object) => ({
  sequence: 100,
  type: 'ROW_UPDATE',
  resource_group: 'translations',
  resource_id: 20,
  record_type: null,
  record_key: '2',
  snapshot_url: null,
  data: null,
  ...change,
});

describe('resources', () => {
  it('asks for every id of a group in one entry', () => {
    expect(resourcesFilter(SYNCED)).toBe(
      'mushafs:1,4,7;quran_core:1;translations:19,20,22,84,85,115,203;' +
        'word_by_word_translations:59;word_by_word_transliterations:60',
    );
  });

  it('numbers the ayat 1 to 6236', () => {
    expect([verseIdOf('1:1'), verseIdOf('2:1'), verseIdOf('114:6')]).toEqual([1, 8, 6236]);
    expect([verseIdOf('1:8'), verseIdOf('115:1'), verseIdOf('x')]).toEqual([null, null, null]);
  });
});

describe('the copy of the Quran text', () => {
  it('is taken whole the first time, and keeps the text exactly as it came', async () => {
    const { copy, verse } = setup();
    expect(copy.usable).toBe(false);
    expect((await copy.refresh())?.status).toBe('done');
    expect(copy.status()).toBe('fresh');
    const v = await verse('1:1');
    expect(v.text_uthmani).toBe(' verse 1 ');
    expect(v).not.toHaveProperty('unused_field');
    expect(v.words.map((w) => w.code_v2)).toEqual(['print 1 word 1', 'print 1 word 2']);
  });

  it('asks only for changes after that, twice a day', async () => {
    const { copy, clock, calls } = setup();
    await copy.refresh();
    const after = calls.length;
    clock.now += DAY / 2 - 1;
    expect(await copy.refresh()).toBeNull();
    clock.now += 1;
    expect((await copy.refresh())?.status).toBe('done');
    const asked = calls.slice(after).map((c) => new URL(c.url));
    expect(asked).toHaveLength(1);
    expect(asked[0]!.searchParams.get('sync_token')).toBe('token-1');
  });

  it('applies changed, added and removed rows in order, over several pages', async () => {
    const data = { id: 2, verse_id: 2, resource_id: 20, language_name: 'english' };
    const { copy, clock, verse } = setup((url) =>
      url.searchParams.has('cursor')
        ? syncAnswer([row({ sequence: 101, data: { ...data, text: 'first change' } })], 'token-2')
        : syncAnswer(
            [
              row({ sequence: 102, data: { ...data, text: 'last change' } }),
              row({ sequence: 103, type: 'ROW_DELETE', record_key: '1' }),
              row({ sequence: 104, type: 'RESOURCE_UPDATE' }),
            ],
            'not this one',
            '/api/v4/resources/sync?cursor=2',
          ),
    );
    await copy.refresh();
    clock.now += DAY;
    expect(await copy.refresh()).toEqual({ status: 'done', changed: ['translations:20'] });
    expect((await verse('1:2')).translations[0]!.text).toBe('last change');
    // The removed translation is not papered over: the request goes to the live API instead.
    await expect(verse('1:1')).rejects.toThrow();
    expect([...(await copyStates(copy))]).toEqual(['token-2']);
  });

  it('starts again from a full copy when its place in the changes is gone', async () => {
    const { copy, clock, calls } = setup(() => json({ error: { code: 'resync_required' } }, 410));
    await copy.refresh();
    clock.now += DAY;
    const before = calls.length;
    expect((await copy.refresh())?.status).toBe('done');
    expect(calls.slice(before).some((c) => c.url.includes('bootstrap=true'))).toBe(true);
  });

  it.each([
    ['a change without its row', () => syncAnswer([row({ type: 'ROW_UPDATE' })], 'token-2')],
    [
      'a change that leaves out the text',
      () => syncAnswer([row({ data: { id: 2, verse_id: 2, resource_id: 20 } })], 'token-2'),
    ],
    [
      'a change that leaves out something it holds',
      () => syncAnswer([row({ data: { id: 2, verse_id: 2, text: 'new' } })], 'token-2'),
    ],
    [
      'a change without its ayah',
      () => syncAnswer([row({ data: { id: 2, resource_id: 20, text: 'new' } })], 'token-2'),
    ],
    ['no token at the end', () => syncAnswer([], null)],
    ['a link to somewhere else', () => syncAnswer([], 't', 'https://elsewhere.test/x')],
    ['an answer of another shape', () => json({ mutations: [] })],
    ['a refusal', () => json({ error: { code: 'forbidden' } }, 403)],
  ])('keeps the copy it has on %s, but not past 7 days', async (_, changes) => {
    const { copy, clock, verse } = setup(changes);
    await copy.refresh();
    clock.now += DAY;
    expect((await copy.refresh())?.status).toBe('failed');
    expect(copy.status()).toBe('fresh');
    expect((await verse('1:2')).translations[0]!.text).toBe('translation 20 of 2');
    clock.now = START + MOST_AGE_MS;
    expect(copy.status()).toBe('expired');
    expect(copy.usable).toBe(false);
  });

  it('stays in use past 7 days while Quran Foundation cannot be reached', async () => {
    const { copy, clock } = setup(() => json({}, 503));
    await copy.refresh();
    clock.now += MOST_AGE_MS;
    expect((await copy.refresh())?.status).toBe('failed');
    expect(copy.status()).toBe('outage');
    expect(copy.usable).toBe(true);
  });

  it('is not started from an incomplete full copy', async () => {
    const { copy, store } = setup();
    const client = new QfSyncClient({
      baseUrl: 'https://api.test/content/api/v4',
      tokens: { clientId: 'cid', getToken: async () => 't', invalidate: () => undefined },
      fetch: (async () => syncAnswer(allCreated().slice(1), 'token-1')) as typeof fetch,
    });
    const partial = new ContentCopy({ client, store, resources: SYNCED, now: () => START });
    expect((await partial.refresh())?.status).toBe('failed');
    expect(store.held.size).toBe(0);
    expect(copy.usable).toBe(false);
  });

  it('leaves the work to another process that has already begun', async () => {
    const { copy, store } = setup();
    store.running = true;
    expect(await copy.refresh()).toEqual({ status: 'busy' });
  });

  it('knows how old it is', () => {
    const end = START + MOST_AGE_MS;
    const at = (refused: boolean, unreachable: number | null) => ({
      token: 't',
      lastSuccessAt: new Date(START),
      refused,
      unreachableAt: unreachable === null ? null : new Date(unreachable),
    });
    expect(copyStatus(at(true, null), end - 1)).toBe('fresh');
    expect(copyStatus(at(false, end - 1), end)).toBe('outage');
    expect(copyStatus(at(true, end - 1), end)).toBe('expired');
    // Nothing recorded, or not lately: the fault may be ours, so it is no outage.
    expect(copyStatus(at(false, null), end)).toBe('expired');
    expect(copyStatus(at(false, end - DAY), end)).toBe('expired');
  });
});

/** The token the next run will go on from. */
async function copyStates(copy: ContentCopy): Promise<(string | null)[]> {
  const { store } = (copy as unknown as { opts: { store: MemorySyncStore } }).opts;
  return [...store.states.values()].map((s) => s.token);
}
