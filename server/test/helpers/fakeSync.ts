import { createFakeFetch, json } from './fakeFetch.js';
import { SYNCED, refName, type Row } from '../../src/qf/sync/resources.js';
import type { SyncState, SyncStore, StoredBlock, SyncWrite } from '../../src/qf/sync/store.js';

/** Two ayat of two words each. The words are placeholders: no Quran text is typed into tests. */
const AYAT = [1, 2];
const WORDS = AYAT.flatMap((verse) =>
  [1, 2].map((position) => ({ id: (verse - 1) * 2 + position, verse, position })),
);

export function records(resource: string): Row[] {
  const [group, id] = resource.split(':');
  switch (group) {
    case 'quran_core':
      return [
        ...AYAT.map((n) => ({
          record_type: 'verse',
          id: n,
          chapter_id: 1,
          verse_number: n,
          verse_key: `1:${n}`,
          text_uthmani: ` verse ${n} `,
          juz_number: 1,
          unused_field: 'dropped',
        })),
        ...WORDS.map((w) => ({
          record_type: 'word',
          id: w.id,
          verse_id: w.verse,
          verse_key: `1:${w.verse}`,
          position: w.position,
          location: `1:${w.verse}:${w.position}`,
          char_type_name: w.position === 2 ? 'end' : 'word',
          text_imlaei: `imlaei ${w.id}`,
        })),
      ];
    case 'mushafs':
      return [
        {
          record_type: 'mushaf_page',
          id: 1,
          page_number: 1,
          first_verse_id: 1,
          last_verse_id: 2,
        },
        ...WORDS.map((w) => ({
          record_type: 'mushaf_word',
          id: w.id,
          word_id: w.id,
          verse_id: w.verse,
          text: `print ${id} word ${w.id}`,
          page_number: 1,
          line_number: w.verse,
        })),
      ];
    case 'translations':
      return AYAT.map((n) => ({
        id: n,
        verse_id: n,
        resource_id: Number(id),
        language_name: 'english',
        text: `translation ${id} of ${n}`,
      }));
    default:
      return WORDS.map((w) => ({
        id: w.id,
        word_id: w.id,
        verse_key: `1:${w.verse}`,
        language_name: 'english',
        text: `${group} ${w.id}`,
      }));
  }
}

export const allCreated = () =>
  SYNCED.map((ref, i) => ({
    sequence: i + 1,
    type: 'RESOURCE_CREATE',
    resource_group: ref.group,
    resource_id: ref.id,
    record_type: null,
    record_key: null,
    data: null,
    snapshot_url: `/api/v4/resources/snapshots/${ref.group}/${ref.id}`,
  }));

export const syncAnswer = (mutations: unknown[], token: string | null, next?: string) =>
  json({
    sync: {
      mutations,
      has_more: next !== undefined,
      next_page_url: next ?? null,
      next_sync_token: token,
    },
  });

/** A Quran Foundation that serves full copies; `changes` answers everything asked with a token. */
export function fakeQf(changes: (url: URL) => Response = () => syncAnswer([], 'token-2')) {
  return createFakeFetch((req) => {
    if (req.url.endsWith('/oauth2/token')) return json({ access_token: 't', expires_in: 3600 });
    const url = new URL(req.url);
    const snapshot = /\/resources\/snapshots\/(\w+)\/(\d+)$/.exec(url.pathname);
    if (snapshot) return json({ records: records(`${snapshot[1]}:${snapshot[2]}`) });
    if (!url.pathname.endsWith('/resources/sync')) return json({}, 404);
    if (url.searchParams.get('bootstrap') === 'true') return syncAnswer(allCreated(), 'token-1');
    return changes(url);
  });
}

export class MemorySyncStore implements SyncStore {
  states = new Map<string, SyncState>();
  held = new Map<string, StoredBlock>();
  running = false;

  async state(filter: string): Promise<SyncState> {
    return (
      this.states.get(filter) ?? {
        token: null,
        lastSuccessAt: null,
        refused: false,
        unreachableAt: null,
      }
    );
  }
  async claim(): Promise<boolean> {
    if (this.running) return false;
    return (this.running = true);
  }
  async blocks(resource?: string): Promise<StoredBlock[]> {
    return [...this.held.values()].filter((b) => !resource || b.resource === resource);
  }
  async save(filter: string, w: SyncWrite): Promise<void> {
    for (const [key, b] of this.held)
      if (w.clear.includes(b.resource) || !w.keep.includes(b.resource)) this.held.delete(key);
    for (const b of w.blocks) this.held.set(`${b.resource}/${b.block}`, b);
    this.states = new Map([
      [filter, { token: w.token, lastSuccessAt: w.at, refused: false, unreachableAt: null }],
    ]);
    this.running = false;
  }
  async fail(filter: string, at: Date | null): Promise<void> {
    const s = await this.state(filter);
    this.states.set(filter, {
      ...s,
      refused: s.refused || !at,
      unreachableAt: at ?? s.unreachableAt,
    });
    this.running = false;
  }
}

export const syncedNames = SYNCED.map(refName);
