import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { importRoots } from '../../src/roots/importRoots.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { fakeQf, MINI_CORPUS } from '../roots/helpers.js';

/** Enough nouns and verbs, with distinct glosses, for four-option questions in chapters 1 and 2. */
const EXTRA: [string, number, number, number, string, string][] = [
  ['2:1:1', 2, 1, 1, 'N', 'book'],
  ['2:1:2', 2, 1, 2, 'N', 'light'],
  ['2:2:1', 2, 2, 1, 'N', 'mercy'],
  ['2:2:2', 2, 2, 2, 'N', 'guidance'],
  ['2:3:1', 2, 3, 1, 'V', 'they believe'],
  ['2:3:2', 2, 3, 2, 'V', 'they spend'],
  ['2:4:1', 2, 4, 1, 'V', 'he said'],
  ['2:4:2', 2, 4, 2, 'V', 'they know'],
  ['2:5:1', 2, 5, 1, 'N', 'mercy'], // a second token of the same lemma as 2:2:1
  ['2:5:2', 2, 5, 2, 'V', 'they believe'], // a second token of the same lemma as 2:3:1
];
const LEMMA: Record<string, string> = {
  '2:1:1': 'كِتَاب',
  '2:1:2': 'نُور',
  '2:2:1': 'رَحْمَة',
  '2:2:2': 'هُدًى',
  '2:3:1': 'آمَنَ',
  '2:3:2': 'أَنفَقَ',
  '2:4:1': 'قَالَ',
  '2:4:2': 'عَلِمَ',
  '2:5:1': 'رَحْمَة',
  '2:5:2': 'آمَنَ',
};

describe.skipIf(!TEST_DATABASE_URL)('vocabulary progress (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-12T11:00:00Z');
  let learner = '';
  let other = '';

  async function newLearner(user: typeof USER_A) {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(user),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    return res.json().learner.id as string;
  }
  const get = async (url: string, user = USER_A) =>
    app.inject({ method: 'GET', url, headers: auth(user) });
  const post = async (url: string, payload: Record<string, unknown>, user = USER_A) =>
    app.inject({ method: 'POST', url, headers: auth(user), payload });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
    await t.db.asService(async (q) => {
      for (const [location, chapter, verse, position, pos, gloss] of EXTRA) {
        await q.query(
          `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, gloss)
           values ($1, $2, $3, $4, $5, $6, 'word', $7)`,
          [location, chapter, verse, position, LEMMA[location], pos, gloss],
        );
      }
    });
    ({ app } = await buildUserDataApp(t.db, { now: () => clock }));
    for (const u of [USER_A, USER_B]) {
      await post('/v1/me', { role: 'learner', adult_attested: true }, u);
    }
    learner = await newLearner(USER_A);
    other = await newLearner(USER_B);
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('a new learner has mastered nothing and everything remains', async () => {
    const res = await get(`/v1/learners/${learner}/vocab/summary`);
    expect(res.statusCode).toBe(200);
    const s = res.json();
    expect(s.mastered).toBe(0);
    expect(s.learning).toBe(0);
    expect(s.due).toBe(0);
    expect(s.total).toBeGreaterThanOrEqual(8);
    expect(s.remaining).toBe(s.total);
    expect(s.coverage).toEqual({ mastered: 0, learning: 0 });
  });

  it('a meaning quiz has four distinct options with the right gloss at the answer index', async () => {
    const res = await get(`/v1/learners/${learner}/vocab/quiz?mode=meaning&count=10&chapter=2`);
    expect(res.statusCode).toBe(200);
    const { questions } = res.json();
    expect(questions.length).toBeGreaterThanOrEqual(4);
    expect(questions.length).toBeLessThanOrEqual(10);
    for (const qn of questions) {
      expect(qn.location.startsWith('2:')).toBe(true);
      expect(new Set(qn.options).size).toBe(4);
      expect(qn.options[qn.answer]).toBe(qn.gloss);
      expect(qn.prompt).toBe(qn.lemma);
      expect(qn.state).toBe('new');
    }
    // One lemma, one question: the two tokens of "mercy" do not both appear.
    expect(new Set(questions.map((q: { lemma: string }) => q.lemma)).size).toBe(questions.length);
  });

  it('a word quiz asks for the Arabic', async () => {
    const res = await get(
      `/v1/learners/${learner}/vocab/quiz?mode=word&count=10&chapter=2&from=1&to=2`,
    );
    const { questions } = res.json();
    expect(questions.length).toBe(4);
    for (const qn of questions) {
      expect(qn.prompt).toBe(qn.gloss);
      expect(qn.options[qn.answer]).toBe(qn.lemma);
      expect(qn.options.every((o: string) => /[؀-ۿ]/.test(o))).toBe(true);
    }
  });

  it('skips words whose kind has fewer than four glosses, and refuses an empty range', async () => {
    const res = await get(
      `/v1/learners/${learner}/vocab/quiz?mode=meaning&count=10&chapter=1&from=1&to=1`,
    );
    // Al-Fatiha 1:1 in the fixture: a noun (asked), a proper noun and two adjectives (too few glosses: skipped).
    expect(res.statusCode).toBe(200);
    const kinds = res.json().questions.map((q: { pos: string }) => q.pos);
    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds.every((k: string) => k === 'N')).toBe(true);
    const none = await get(
      `/v1/learners/${learner}/vocab/quiz?mode=meaning&count=10&chapter=1&from=99&to=99`,
    );
    expect(none.statusCode).toBe(400);
    expect(none.json().error.code).toBe('too_few_words');
  });

  it('rejects a bad mode', async () => {
    expect((await get(`/v1/learners/${learner}/vocab/quiz?mode=nonsense`)).statusCode).toBe(400);
  });

  it('maps legacy correct answers to Good without bypassing FSRS mastery; only for this learner', async () => {
    const url = `/v1/learners/${learner}/vocab/answer`;
    let last: Awaited<ReturnType<typeof post>> | undefined;
    for (let i = 0; i < 3; i++)
      last = await post(url, { lemma: 'رَحْمَة', correct: true, date: '2026-11-12' });
    expect(last!.statusCode).toBe(200);
    expect(last!.json()).toMatchObject({
      lemma: 'رَحْمَة',
      state: 'learning',
      streak: 3,
      due_on: '2026-11-15',
      reps: 3,
    });
    const mine = (await get(`/v1/learners/${learner}/vocab/summary`)).json();
    expect(mine.mastered).toBe(0);
    expect(mine.remaining).toBe(mine.total - 1);
    // Coverage is the share of every Qur'an word occurrence taken by the learner's words:
    // "mercy" occurs twice and is still learning under FSRS.
    const totalWords = (
      await t.db.asService((q) => q.query('select count(*)::int as n from quran_words'))
    ).rows[0].n as number;
    expect(mine.coverage.mastered).toBe(0);
    expect(mine.coverage.learning).toBeCloseTo(2 / totalWords, 10);
    const theirs = (await get(`/v1/learners/${other}/vocab/summary`, USER_B)).json();
    expect(theirs.mastered).toBe(0);
  });

  it('a wrong answer maps to Again and remains due on the review date', async () => {
    const res = await post(`/v1/learners/${learner}/vocab/answer`, {
      lemma: 'كِتَاب',
      correct: true,
    });
    expect(res.json()).toMatchObject({ state: 'learning', streak: 1 });
    const wrong = await post(`/v1/learners/${learner}/vocab/answer`, {
      lemma: 'كِتَاب',
      correct: false,
    });
    expect(wrong.json()).toMatchObject({
      state: 'learning',
      streak: 0,
      due_on: '2026-11-12',
    });
    const s = (await get(`/v1/learners/${learner}/vocab/summary`)).json();
    expect(s.learning).toBe(2);
    expect(s.due).toBe(1);
    // Both the earlier "mercy" and this "book" card count toward learning coverage.
    const totalWords = (
      await t.db.asService((q) => q.query('select count(*)::int as n from quran_words'))
    ).rows[0].n as number;
    expect(s.coverage.learning).toBeCloseTo(3 / totalWords, 10);
  });

  it('a review quiz puts due words first, then learning, then new', async () => {
    // Move the clock past the due dates by sending a later client date on the next answer.
    const res = await get(`/v1/learners/${learner}/vocab/quiz?mode=review&count=10`);
    expect(res.statusCode).toBe(200);
    const { questions } = res.json();
    expect(questions[0].lemma).toBe('كِتَاب'); // learning, due tomorrow: ahead of every new word
    expect(questions.some((q: { lemma: string }) => q.lemma === 'رَحْمَة')).toBe(true); // mastered, due in a week
    expect(questions[0].state).toBe('learning');
  });

  it('answering a lemma outside the vocabulary is a 404, and another user cannot answer for me', async () => {
    expect(
      (await post(`/v1/learners/${learner}/vocab/answer`, { lemma: 'nope', correct: true }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await post(
          `/v1/learners/${learner}/vocab/answer`,
          { lemma: 'كِتَاب', correct: true },
          USER_B,
        )
      ).statusCode,
    ).toBe(404);
  });

  it('lists words by state, search and chapter, with an alphabetical cursor', async () => {
    const learning = (
      await get(`/v1/learners/${learner}/vocab/words?state=learning&sort=alpha`)
    ).json();
    expect(learning.total).toBe(2);
    expect(
      learning.words.find((word: { lemma: string }) => word.lemma === 'رَحْمَة'),
    ).toMatchObject({
      lemma: 'رَحْمَة',
      gloss: 'mercy',
      state: 'learning',
      streak: 3,
      example: '2:2:1',
      occurrences: 2,
    });
    const found = (await get(`/v1/learners/${learner}/vocab/words?q=MERCY`)).json();
    expect(found.words.map((w: { lemma: string }) => w.lemma)).toEqual(['رَحْمَة']);
    const ch2 = (await get(`/v1/learners/${learner}/vocab/words?chapter=2&sort=alpha`)).json();
    expect(ch2.total).toBe(8);
    const page = (await get(`/v1/learners/${learner}/vocab/words?limit=3&sort=alpha`)).json();
    expect(page.words).toHaveLength(3);
    expect(page.next).toBe(page.words[2].lemma);
    const after = (
      await get(
        `/v1/learners/${learner}/vocab/words?limit=3&sort=alpha&cursor=${encodeURIComponent(page.next)}`,
      )
    ).json();
    expect(after.words[0].lemma > page.next).toBe(true);
    const newOnes = (await get(`/v1/learners/${learner}/vocab/words?state=new&sort=alpha`)).json();
    expect(newOnes.total).toBe(page.total - 2);
  });

  it('filters by part of speech, defaults to frequency, and reports the filtered top-100 share', async () => {
    const nouns = (await get(`/v1/learners/${learner}/vocab/words?pos=N`)).json();
    expect(nouns.words[0]).toMatchObject({ lemma: 'رَحْمَة', occurrences: 2 });
    expect(nouns.words.every((w: { pos: string }) => w.pos === 'N')).toBe(true);
    expect(nouns.topShare).toBeGreaterThan(0);

    const verbs = (await get(`/v1/learners/${learner}/vocab/words?pos=V`)).json();
    expect(verbs.total).toBeGreaterThan(0);
    expect(verbs.words.every((w: { pos: string }) => w.pos === 'V')).toBe(true);
    expect((await get(`/v1/learners/${learner}/vocab/words?pos=bad`)).statusCode).toBe(400);
    expect((await get(`/v1/learners/${learner}/vocab/words?sort=bad`)).statusCode).toBe(400);
  });

  it('starts a word once from its tapped example and reads its current state', async () => {
    const lemma = encodeURIComponent('آمَنَ');
    const url = `/v1/learners/${learner}/vocab/words/${lemma}`;
    const initial = await get(url);
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toEqual({
      lemma: 'آمَنَ',
      state: 'new',
      streak: 0,
      due_on: null,
      example: null,
    });

    const started = await post(`${url}/start`, { example: '2:3:1', date: '2026-11-13' });
    expect(started.statusCode).toBe(200);
    expect(started.json()).toEqual({
      lemma: 'آمَنَ',
      state: 'learning',
      streak: 0,
      due_on: '2026-11-13',
      example: '2:3:1',
    });
    expect((await get(url)).json()).toEqual(started.json());

    // Starting again never resets progress or replaces the example the learner originally tapped.
    await post('/v1/learners/' + learner + '/vocab/answer', {
      lemma: 'آمَنَ',
      correct: true,
      date: '2026-11-13',
    });
    const again = await post(`${url}/start`, { example: '2:5:2', date: '2026-11-14' });
    expect(again.json()).toMatchObject({
      lemma: 'آمَنَ',
      state: 'learning',
      streak: 1,
      due_on: '2026-11-13',
      example: '2:3:1',
    });
    expect((await post(`${url}/start`, { example: '2:3:1' }, USER_B)).statusCode).toBe(404);
    expect((await post(`${url}/start`, { example: '2:4:1' })).statusCode).toBe(400);
  });

  it('the account export carries word progress', async () => {
    const res = await get('/v1/me/export');
    expect(res.statusCode).toBe(200);
    expect(res.json().word_progress).toHaveLength(3);
  });
});

describe.skipIf(!TEST_DATABASE_URL)(
  'vocabulary word search keeps every match (Postgres + RLS)',
  () => {
    let t: Awaited<ReturnType<typeof createTestDb>>;
    let app: FastifyInstance;
    const clock = new Date('2026-11-12T11:00:00Z');
    let learner = '';

    // One needle ("book") hits a Latin lemma exactly, an Arabic lemma through its gloss, and a
    // third lemma through both its lemma and gloss — so the search must return all three
    // rather than collapsing to the exact match alone.
    const SEARCH_WORDS: [string, number, number, number, string, string, string][] = [
      ['2:1:1', 2, 1, 1, 'N', 'book', 'a written work'],
      ['2:2:1', 2, 2, 1, 'N', 'كِتَاب', 'book'],
      ['2:3:1', 2, 3, 1, 'N', 'booklet', 'a small book'],
    ];

    beforeAll(async () => {
      t = await createTestDb();
      await createAuthUsers(t.url, [USER_A]);
      await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
      await t.db.asService(async (q) => {
        for (const [location, chapter, verse, position, pos, lemma, gloss] of SEARCH_WORDS) {
          await q.query(
            `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label, gloss)
           values ($1, $2, $3, $4, $5, $6, 'word', $7)`,
            [location, chapter, verse, position, lemma, pos, gloss],
          );
        }
      });
      ({ app } = await buildUserDataApp(t.db, { now: () => clock }));
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(USER_A),
        payload: { role: 'learner', adult_attested: true },
      });
      const created = await app.inject({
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
      learner = created.json().learner.id as string;
    });

    afterAll(async () => {
      await app?.close();
      await t?.drop();
    });

    const words = async (q: string) =>
      (
        await app.inject({
          method: 'GET',
          url: `/v1/learners/${learner}/vocab/words?q=${encodeURIComponent(q)}`,
          headers: auth(USER_A),
        })
      ).json();

    it('returns every gloss and lemma match', async () => {
      const res = await words('book');
      const lemmas = res.words.map((w: { lemma: string }) => w.lemma);
      expect(res.total).toBe(3);
      expect(new Set(lemmas)).toEqual(new Set(['book', 'كِتَاب', 'booklet']));
    });

    it('still returns a word matched only through its gloss', async () => {
      const res = await words('written');
      expect(res.words.map((w: { lemma: string }) => w.lemma)).toEqual(['book']);
    });
  },
);
