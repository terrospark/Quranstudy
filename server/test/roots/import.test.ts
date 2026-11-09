import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { bwToArabic } from '../../src/roots/corpus.js';
import { importRoots } from '../../src/roots/importRoots.js';
import { fakeQf, MINI_CORPUS } from './helpers.js';

describe.skipIf(!TEST_DATABASE_URL)('root import (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  const count = async (table: string) =>
    (await t.db.asService((q) => q.query(`select count(*)::int as n from ${table}`))).rows[0]
      .n as number;

  beforeAll(async () => {
    t = await createTestDb();
  });
  afterAll(async () => {
    await t.drop();
  });

  // First, while the database is still empty: a failed import must leave it empty.
  it('fails when numbering drifts, and writes nothing', async () => {
    await expect(
      importRoots({
        db: t.db,
        corpusText: MINI_CORPUS,
        qf: fakeQf({ shift: true }),
        chapters: [1],
      }),
    ).rejects.toThrow(/numbering/);
    expect(await count('quran_words')).toBe(0);
    expect(await count('quran_roots')).toBe(0);
  });

  it('imports words, roots, glosses and counts', async () => {
    const qf = fakeQf();
    const r = await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf, chapters: [1] });
    expect(r).toEqual({ words: 8, roots: 6, unmatched: 0 });
    expect(await count('quran_words')).toBe(8);
    const rhm = (
      await t.db.asService((q) => q.query(`select * from quran_roots where root = 'رحم'`))
    ).rows[0];
    expect(rhm).toMatchObject({ root_bw: 'rHm', occurrences: 2, forms: 2 });
    const w = (
      await t.db.asService((q) => q.query(`select * from quran_words where location = '1:2:1'`))
    ).rows[0];
    expect(w).toMatchObject({
      root: 'حمد',
      gloss: 'All praises and thanks',
      form_label: 'noun',
      chapter: 1,
      verse: 2,
      position: 1,
    });
    expect(qf.calls[0]).toMatchObject({ path: '/verses/by_chapter/1', query: { words: 'true' } });
  });

  it('stores the lemma in Arabic letters', async () => {
    const w = (
      await t.db.asService((q) => q.query(`select lemma from quran_words where location = '1:2:1'`))
    ).rows[0];
    expect(w.lemma).toBe(bwToArabic('Hamod'));
  });

  it('is safe to re-run', async () => {
    await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
    expect(await count('quran_words')).toBe(8);
    expect(await count('quran_roots')).toBe(6);
  });

  it('skips QF end markers', async () => {
    const rows = (
      await t.db.asService((q) =>
        q.query(`select location from quran_words where location like '1:1:5'`),
      )
    ).rows;
    expect(rows).toHaveLength(0);
  });
});
