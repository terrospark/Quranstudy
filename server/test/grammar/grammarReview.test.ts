import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { reviewGrammarItem } from '../../src/grammar/grammarReview.js';
import { isLearnerVisible, loadGrammarBank } from '../../src/grammar/bank.js';

describe.skipIf(!TEST_DATABASE_URL)('grammar review (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: Awaited<ReturnType<typeof buildUserDataApp>>['app'];
  let learner: string;

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, {
      now: () => new Date('2026-11-24T11:00:00Z'),
      meta: null,
    }));
    await app.inject({
      method: 'POST',
      url: '/v1/me',
      headers: auth(USER_A),
      payload: { role: 'learner', adult_attested: true },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    learner = res.json().learner.id as string;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const review = (
    itemId: string,
    rating: 'again' | 'hard' | 'good',
    today: string,
    requestId: string,
  ) =>
    t.db.asService((q) =>
      reviewGrammarItem({
        queryable: q,
        learnerId: learner,
        itemId,
        topic: 'cases',
        rating,
        today,
        requestId,
      }),
    );

  it('creates a card on first review', async () => {
    const r = await review(
      'cases.01',
      'good',
      '2026-11-24',
      '11111111-1111-4111-8111-111111111111',
    );
    expect(r.item_type).toBe('grammar_item');
    expect(r.key).toBe('cases.01');
    expect(r.topic).toBe('cases');
    expect(r.reps).toBe(1);
    // A brand-new card passes through FSRS Learning (10-minute step), so it is due again the same day.
    expect(r.due_on >= '2026-11-24').toBe(true);
    expect(r.scheduled_days).toBe(0);
    const rows = await t.db.asService((q) =>
      q.query<{ reps: number; topic: string; last_reviewed_on: string }>(
        `select reps, topic, to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on
           from grammar_progress where learner_id = $1 and item_id = 'cases.01'`,
        [learner],
      ),
    );
    expect(rows.rows).toEqual([{ reps: 1, topic: 'cases', last_reviewed_on: '2026-11-24' }]);
  });

  it('again resets to learning and increments lapses on a reviewed card', async () => {
    await t.db.asService((q) =>
      q.query(
        `insert into grammar_progress
           (learner_id, item_id, topic, state, due_on, stability, difficulty, fsrs_state,
            scheduled_days, reps, lapses, last_rating, scheduler_version, last_reviewed_at, last_reviewed_on)
         values ($1, 'cases.02', 'cases', 'mastered', '2026-11-20', 30, 5, 2, 30, 4, 0, 3, 1,
                 '2026-10-20T10:00:00Z', '2026-10-20')`,
        [learner],
      ),
    );
    const r = await review(
      'cases.02',
      'again',
      '2026-11-24',
      '22222222-2222-4222-8222-222222222222',
    );
    expect(r.state).toBe('learning');
    expect(r.lapses).toBe(1);
    expect(r.reps).toBe(5);
    expect(r.rating).toBe('again');
  });

  it('same request_id returns the stored result and reps stay 1', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const first = await review('cases.03', 'good', '2026-11-24', id);
    const second = await review('cases.03', 'again', '2026-11-24', id);
    expect(second).toEqual(first);
    const rows = await t.db.asService((q) =>
      q.query<{ reps: number }>(
        `select reps from grammar_progress where learner_id = $1 and item_id = 'cases.03'`,
        [learner],
      ),
    );
    expect(rows.rows[0]!.reps).toBe(1);
  });

  it('RLS: USER_B cannot read USER_A grammar_progress', async () => {
    const own = await t.db.asUser(USER_A.id, (q) =>
      q.query(`select 1 from grammar_progress where learner_id = $1`, [learner]),
    );
    expect(own.rows.length).toBeGreaterThan(0);
    const other = await t.db.asUser(USER_B.id, (q) =>
      q.query(`select 1 from grammar_progress where learner_id = $1`, [learner]),
    );
    expect(other.rows).toHaveLength(0);
  });
  it('a hidden item is never due in Review and cannot be reviewed', async () => {
    const hidden = loadGrammarBank().items.find((i) => !isLearnerVisible(i));
    expect(hidden).toBeDefined();
    await t.db.asService((q) =>
      q.query(
        `insert into grammar_progress (learner_id, item_id, topic, state, due_on, reps)
         values ($1, $2, $3, 'learning', '2026-11-10', 1)`,
        [learner, hidden!.id, hidden!.topic],
      ),
    );
    const due = await app.inject({
      method: 'GET',
      url: `/v1/learners/${learner}/reviews/due?include=grammar_item&date=2026-11-24`,
      headers: auth(USER_A),
    });
    expect(due.statusCode).toBe(200);
    const keys = (due.json().due as { key: string }[]).map((d) => d.key);
    expect(keys).not.toContain(hidden!.id);
    const post = await app.inject({
      method: 'POST',
      url: `/v1/learners/${learner}/grammar/items/${hidden!.id}/review`,
      headers: auth(USER_A),
      payload: {
        correct_first_try: true,
        used_hint: false,
        request_id: '22222222-2222-4222-8222-222222222222',
      },
    });
    expect(post.statusCode).toBe(404);
  });
});
