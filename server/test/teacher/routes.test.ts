import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import {
  GUEST_TASTE_SAMPLE,
  teacherLearnerRoutes,
  teacherPublicRoutes,
} from '../../src/teacher/routes.js';

function makeAuthApp() {
  const app = Fastify();
  app.addHook('onRequest', async (req) => {
    (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
  });
  return app;
}

describe('teacherPublicRoutes', () => {
  it('GET /teacher/guest-sample returns Taste of Al-Fatihah with MAQAM CC-BY-4.0 attribution', async () => {
    const app = Fastify();
    await app.register(sensible);
    await teacherPublicRoutes(app, { db: null });

    const res = await app.inject({ method: 'GET', url: '/teacher/guest-sample' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(GUEST_TASTE_SAMPLE);
    expect(res.headers['cache-control']).toContain('public');
  });

  it('GET /teacher/pack/prayer_surahs returns CC-BY-4.0 Focus Track morphology pack', async () => {
    const app = Fastify();
    await app.register(sensible);
    const db = {
      asService: async (
        fn: (q: { query: (sql: string) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string) => {
            if (/from quran_words/i.test(sql)) {
              return {
                rows: [
                  {
                    location: '1:1:1',
                    chapter: 1,
                    verse: 1,
                    position: 1,
                    root: 'سمو',
                    lemma: 'ٱسْم',
                    pos: 'N',
                    form_label: 'noun',
                    gloss: 'In the name',
                    wazn: 'فِعْل',
                    verb_form: null,
                    clitics: [{ slot: 'prc1', tag: 'bi_prep', arabic: 'بِـ' }],
                  },
                ],
              };
            }
            return { rows: [] };
          },
        }),
    };
    await teacherPublicRoutes(app, { db: db as never });

    const res = await app.inject({ method: 'GET', url: '/teacher/pack/prayer_surahs' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      trackId: 'prayer_surahs',
      license: 'CC-BY-4.0',
      chapters: [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114],
    });
    expect(res.json().words).toHaveLength(1);
  });
});

describe('teacherLearnerRoutes', () => {
  const LEARNER_ID = '00000000-0000-4000-8000-000000000001';

  it('GET /learners/:id/teacher/feed adapts terminology for under_13 and computes real coverage', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const query = vi.fn(async (sql: string) => {
      if (/as cnt/i.test(sql)) return { rows: [{ cnt: 2 }] };
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: 'under_13' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/from user_vocab_records/i.test(sql)) {
        return {
          rows: [
            {
              lemma: 'ٱسْم',
              learning_state: 'established',
              stability: 12,
              difficulty: 4,
              fsrs_state: 2,
              scheduled_days: 12,
              reps: 5,
              lapses: 0,
              last_reviewed_at: '2026-12-10T00:00:00Z',
              last_reviewed_on: '2026-12-10',
              due_on: '2026-12-22',
            },
          ],
        };
      }
      if (/from skill_progress/i.test(sql)) return { rows: [] };
      if (/from quran_words qw/i.test(sql)) {
        return {
          rows: [
            {
              location: '1:1:1',
              chapter: 1,
              verse: 1,
              position: 1,
              imlaei_text: 'بِسْمِ',
              lemma: 'ٱسْم',
              root: 'سمو',
              wazn: 'فِعْل',
              pos: 'N',
              gloss: 'In the name',
              core_node_ids: ['l2:lemma:ٱسْم'],
            },
            {
              location: '1:1:2',
              chapter: 1,
              verse: 1,
              position: 2,
              imlaei_text: 'اللَّهِ',
              lemma: 'ٱللَّه',
              root: 'أله',
              wazn: null,
              pos: 'PN',
              gloss: 'of Allah',
              core_node_ids: ['l2:lemma:ٱللَّه'],
            },
          ],
        };
      }
      if (/from knowledge_nodes/i.test(sql)) {
        return {
          rows: [
            {
              id: 'l2:lemma:ٱللَّه',
              layer: 2,
              node_type: 'lemma',
              arabic_label: 'ٱللَّه',
              corpus_occurrences: 2699,
            },
          ],
        };
      }
      if (/from learner_queued_words/i.test(sql)) return { rows: [] };
      if (/as cnt/i.test(sql)) return { rows: [{ cnt: 2 }] };
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query }),
        asService: async (fn: (q: { query: typeof query }) => Promise<unknown>) => fn({ query }),
      } as never,
      now: () => new Date('2026-12-11T10:00:00Z'),
    });

    const res = await app.inject({ method: 'GET', url: `/learners/${LEARNER_ID}/teacher/feed` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      terminologyMode: 'intuitive',
      coverage: { knownTokens: 1, totalTokens: 2, percent: 50 },
      dueCount: 2,
      nextTarget: {
        nodeId: 'l2:lemma:ٱللَّه',
        reason: 'i_plus_1_unlock',
        corpusOccurrences: 2699,
      },
    });
  });

  it('POST /learners/:id/teacher/frontier/queue-word queues an unknown Read-tab word idempotently', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const replayStore = new Map<string, unknown>();
    const query = vi.fn(async (sql: string, params: unknown[] = []) => {
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/select result from offline_replay_events/i.test(sql)) {
        const key = `${String(params[0])}|${String(params[1])}`;
        return { rows: replayStore.has(key) ? [{ result: replayStore.get(key) }] : [] };
      }
      if (/insert into offline_replay_events/i.test(sql)) {
        const key = `${String(params[0])}|${String(params[1])}`;
        replayStore.set(key, JSON.parse(String(params[3])));
        return { rows: [] };
      }
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query }),
      } as never,
    });

    const payload = {
      request_id: '7a1c2b3d-0000-4000-8000-000000000099',
      lemma: 'رَحِيم',
      sourceLocation: '1:1:4',
    };
    const first = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/teacher/frontier/queue-word`,
      payload,
    });
    const second = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/teacher/frontier/queue-word`,
      payload,
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ queued: true, lemma: 'رَحِيم' });
  });

  it('GET /learners/:id/teacher/comprehension-page/:page returns 4-level fading states for any page 1-604', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const query = vi.fn(async (sql: string) => {
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/from user_vocab_records/i.test(sql)) {
        return {
          rows: [
            {
              lemma: 'ٱللَّه',
              learning_state: 'mastered',
              stability: 40,
              difficulty: 3,
              fsrs_state: 2,
              scheduled_days: 40,
              reps: 12,
              lapses: 0,
              last_reviewed_at: '2026-12-10T00:00:00Z',
              last_reviewed_on: '2026-12-10',
              due_on: '2027-01-19',
            },
          ],
        };
      }
      if (/from skill_progress/i.test(sql)) return { rows: [] };
      if (/from quran_words/i.test(sql)) {
        return {
          rows: [
            {
              location: '1:1:1',
              lemma: 'ٱسْم',
              root: 'سمو',
              wazn: 'فِعْل',
              clitics: [],
              gloss: 'In the name',
            },
            {
              location: '1:1:2',
              lemma: 'ٱللَّه',
              root: 'أله',
              wazn: null,
              clitics: [],
              gloss: 'of Allah',
            },
          ],
        };
      }
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query }),
        asService: async (fn: (q: { query: typeof query }) => Promise<unknown>) => fn({ query }),
      } as never,
      now: () => new Date('2026-12-11T10:00:00Z'),
    });

    const res = await app.inject({
      method: 'GET',
      url: `/learners/${LEARNER_ID}/teacher/comprehension-page/1?locations=1:1:1,1:1:2`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      page: 1,
      words: [
        expect.objectContaining({ location: '1:1:1', fadingLevel: 0 }),
        expect.objectContaining({ location: '1:1:2', fadingLevel: 3 }),
      ],
    });
  });
});
