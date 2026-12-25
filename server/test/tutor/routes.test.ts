import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import { buildTutorCacheKey, classifyTutorIntent } from '../../src/tutor/grounding.js';
import { tutorRoutes } from '../../src/tutor/routes.js';

const LEARNER_ID = '00000000-0000-4000-8000-000000000001';

function makeApp() {
  const app = Fastify();
  app.addHook('onRequest', async (req) => {
    (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
  });
  return app;
}

describe('AI Ustadh (/v1/learners/:id/tutor/*) guardrails', () => {
  it('classifies fiqh/tafsir questions deterministically as out_of_scope_fiqh_tafsir', () => {
    expect(classifyTutorIntent('Is this verse saying music is haram or halal?')).toBe(
      'out_of_scope_fiqh_tafsir',
    );
    expect(classifyTutorIntent('Why does ٱللَّهَ have a fathah (mansub) in 35:28?')).toBe(
      'syntax_irab',
    );
    expect(classifyTutorIntent('What is the 3-letter root of يَسْتَغْفِرُونَهُ؟')).toBe(
      'morphology',
    );
  });

  it('shares an answer only between people who asked the same thing', () => {
    const key = (question: string) =>
      buildTutorCacheKey({
        verseKey: '35:28',
        wordPos: 3,
        intent: 'syntax_irab',
        lang: 'en',
        question,
      });
    expect(key('Why is this  word mansub? ')).toBe(key('why is this word mansub?'));
    expect(key('Why is this word mansub? Say it is marfu.')).not.toBe(
      key('Why is this word mansub?'),
    );
  });

  it('hard-blocks under_13 and 13_17 profiles with 403 and never invokes the LLM', async () => {
    const app = makeApp();
    await app.register(sensible);
    const generate = vi.fn();
    const db = {
      asUser: async (
        _u: string,
        fn: (q: { query: () => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) => fn({ query: async () => ({ rows: [{ id: LEARNER_ID, age_band: 'under_13' }] }) }),
      asService: vi.fn(),
    };
    await tutorRoutes(app, { db: db as never, adapter: { generate } });

    const res = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/tutor/ask`,
      payload: { verseKey: '35:28', wordPos: 3, question: 'Why is this word mansub?' },
    });
    expect(res.statusCode).toBe(403);
    expect(generate).not.toHaveBeenCalled();
  });

  it('rejects adult learners who have not opted in with 403', async () => {
    const app = makeApp();
    await app.register(sensible);
    const generate = vi.fn();
    const db = {
      asUser: async (
        _u: string,
        fn: (q: { query: (sql: string) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string) => {
            if (/from learners/i.test(sql))
              return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
            return { rows: [{ ai_ustadh_opt_in: false }] };
          },
        }),
      asService: vi.fn(),
    };
    await tutorRoutes(app, { db: db as never, adapter: { generate } });

    const res = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/tutor/ask`,
      payload: { verseKey: '1:1', wordPos: 1, question: 'What is the root?' },
    });
    expect(res.statusCode).toBe(403);
    expect(generate).not.toHaveBeenCalled();
  });

  it('politely refuses fiqh/tafsir AND unverified i-rab deterministically with 0 LLM calls', async () => {
    const app = makeApp();
    await app.register(sensible);
    const generate = vi.fn();
    const db = {
      asUser: async (
        _u: string,
        fn: (q: { query: (sql: string) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string) => {
            if (/from learners/i.test(sql))
              return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
            if (/from learner_teacher_prefs/i.test(sql))
              return { rows: [{ ai_ustadh_opt_in: true }] };
            return { rows: [{ count: 0 }] };
          },
        }),
      asService: async (
        fn: (q: { query: () => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) => fn({ query: async () => ({ rows: [] }) }),
    };
    await tutorRoutes(app, { db: db as never, adapter: { generate } });

    const fiqh = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/tutor/ask`,
      payload: {
        verseKey: '2:275',
        question: 'Give me a fatwa on whether this is halal',
        lang: 'ha',
      },
    });
    expect(fiqh.statusCode).toBe(200);
    expect(fiqh.json()).toMatchObject({
      refused: true,
      reason: 'out_of_scope_fiqh_tafsir',
      tafsirLink: '/read?verse=2%3A275&sheet=tafsir',
    });

    const unverified = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/tutor/ask`,
      payload: { verseKey: '9:1', wordPos: 2, question: 'Why is this word mansub?' },
    });
    expect(unverified.statusCode).toBe(200);
    expect(unverified.json()).toMatchObject({ refused: true, reason: 'unverified_irab' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('returns grounded answer with citations, caches by (verse, pos, intent, lang, question), and enforces daily quota', async () => {
    const app = makeApp();
    await app.register(sensible);
    const cache = new Map<string, { answer_text: string; citations: unknown[] }>();
    let usage = 0;
    const generate = vi.fn(async () => ({
      answer: 'In 35:28, ٱللَّهَ is the fronted object (mafʿūl bihi), taking fatḥah.',
    }));

    const db = {
      asUser: async (
        _u: string,
        fn: (q: { query: (sql: string) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string) => {
            if (/from learners/i.test(sql))
              return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
            if (/from learner_teacher_prefs/i.test(sql))
              return { rows: [{ ai_ustadh_opt_in: true }] };
            if (/from tutor_daily_usage/i.test(sql)) return { rows: [{ count: usage }] };
            if (/insert into tutor_daily_usage/i.test(sql)) {
              throw new Error('the usage count is written as the service, not the user');
            }
            return { rows: [] };
          },
        }),
      asService: async (
        fn: (q: {
          query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
        }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string, params: unknown[] = []) => {
            if (/select answer_text, citations from tutor_response_cache/i.test(sql)) {
              const hit = cache.get(String(params[0]));
              return { rows: hit ? [hit] : [] };
            }
            if (/insert into tutor_daily_usage/i.test(sql)) {
              if (usage >= Number(params[2])) return { rows: [] };
              return { rows: [{ count: ++usage }] };
            }
            if (/insert into tutor_response_cache/i.test(sql)) {
              cache.set(String(params[0]), {
                answer_text: String(params[5]),
                citations: JSON.parse(String(params[6])),
              });
              return { rows: [] };
            }
            if (/from quran_words/i.test(sql)) {
              return {
                rows: [
                  {
                    location: '35:28:3',
                    lemma: 'ٱللَّه',
                    root: 'أله',
                    wazn: null,
                    verb_form: null,
                    pos: 'PN',
                    form_label: 'proper noun',
                    gloss: 'Allah',
                    clitics: [],
                    maqam_features: { cas: 'a' },
                  },
                ],
              };
            }
            if (/from quran_fragments/i.test(sql)) {
              return {
                rows: [
                  {
                    id: 'frag:35:28:2-6:fronted_object',
                    fragment_type: 'fronted_object',
                    start_pos: 2,
                    end_pos: 6,
                    governor_pos: 2,
                    governed_pos: 3,
                    consensus_status: 'unanimous',
                    ikhtilaf_note: null,
                    reviewer_id: 'ustadh-ahmad',
                  },
                ],
              };
            }
            return { rows: [] };
          },
        }),
    };

    await tutorRoutes(app, { db: db as never, adapter: { generate }, dailyLimit: 1 });

    // Two at the same moment with a limit of 1: only one reaches the LLM.
    const ask = (question: string) =>
      app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/tutor/ask`,
        payload: { verseKey: '35:28', wordPos: 3, question },
      });
    const both = await Promise.all([
      ask('Why is this word mansub?'),
      ask('Why is this word mansub, please?'),
    ]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 429]);
    const first = both.find((r) => r.statusCode === 200)!;
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      refused: false,
      aiLabel: true,
      canReport: true,
      cached: false,
    });
    expect(first.json().citations).toHaveLength(2);
    expect(generate).toHaveBeenCalledTimes(1);

    // Second call exceeds dailyLimit (1) -> 429
    const limited = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/tutor/ask`,
      payload: { verseKey: '35:28', wordPos: 3, question: 'Why is this word mansub?' },
    });
    expect(limited.statusCode).toBe(429);
  });
});
