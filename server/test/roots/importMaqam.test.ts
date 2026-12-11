import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { importMaqam } from '../../src/roots/importMaqam.js';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';

const MINI_MAQAM = [
  'location,uthmani,imlaei,pos,lex,root,pattern,verb_form,asp,cas,gen,mod,num,per,stt,vox,prc3,prc2,prc1,prc0,enc0,enc1',
  '1:1:1,بِسْمِ,بِسْمِ,noun,ٱسْم_1,س.م.و,فِعْل,na,na,g,m,na,s,na,c,na,0,0,bi_prep,0,0,0',
  '1:1:2,ٱللَّهِ,اللَّهِ,noun_prop,ٱللَّه_1,أ.ل.ه,فَعَال,na,na,g,m,na,s,na,d,na,0,0,0,0,0,0',
  '1:1:3,ٱلرَّحْمَـٰنِ,الرَّحْمَنِ,adj,رَحْمَٰن_1,ر.ح.م,فَعْلَان,na,na,g,m,na,s,na,d,na,0,0,0,al_det,0,0',
  '1:1:4,ٱلرَّحِيمِ,الرَّحِيمِ,adj,رَحِيم_1,ر.ح.م,فَعِيل,na,na,g,m,na,s,na,d,na,0,0,0,al_det,0,0',
].join('\n');

function fakeQf(opts: { shift?: boolean } = {}) {
  return {
    async get() {
      const words = [
        { position: 1, char_type_name: 'word', translation: { text: 'In the name' } },
        { position: 2, char_type_name: 'word', translation: { text: 'of Allah' } },
        { position: 3, char_type_name: 'word', translation: { text: 'the Most Gracious' } },
        ...(opts.shift
          ? []
          : [{ position: 4, char_type_name: 'word', translation: { text: 'the Most Merciful' } }]),
        { position: 5, char_type_name: 'end', translation: { text: '(1)' } },
      ];
      return {
        verses: [{ verse_key: '1:1', words }],
        pagination: { next_page: null },
      };
    },
  };
}

describe('importMaqam (unit — zero-mismatch & atomic batching)', () => {
  it('throws and never opens a DB transaction when MAQAM and QF word numbering disagree', async () => {
    const asService = vi.fn();
    await expect(
      importMaqam({
        db: { asService } as never,
        maqamText: MINI_MAQAM,
        qf: fakeQf({ shift: true }),
        chapters: [1],
      }),
    ).rejects.toThrow(/Word numbering differs between MAQAM and Quran Foundation.*1:1/);
    expect(asService).not.toHaveBeenCalled();
  });

  it('writes roots, words, verified lemmas, and Layer 1–2 knowledge graph in one service transaction', async () => {
    const queries: string[] = [];
    const db = {
      asService: async (fn: (q: { query: (sql: string) => Promise<unknown> }) => Promise<void>) =>
        fn({
          query: async (sql: string) => {
            queries.push(sql);
            return { rowCount: 1, rows: [] };
          },
        }),
    };

    const res = await importMaqam({
      db: db as never,
      maqamText: MINI_MAQAM,
      qf: fakeQf(),
      datasetVersion: '1.0',
      chapters: [1],
    });

    expect(res).toEqual({
      words: 4,
      roots: 3,
      lemmas: 4,
      knowledgeNodes: 13,
      knowledgeEdges: 8,
      unmatched: 0,
    });
    expect(queries.some((s) => /insert into quran_roots/i.test(s))).toBe(true);
    expect(queries.some((s) => /insert into quran_words/i.test(s))).toBe(true);
    expect(queries.some((s) => /insert into quran_lemmas/i.test(s))).toBe(true);
    expect(queries.some((s) => /insert into knowledge_nodes/i.test(s))).toBe(true);
    expect(queries.some((s) => /insert into knowledge_edges/i.test(s))).toBe(true);
    expect(queries.some((s) => /insert into word_knowledge_nodes/i.test(s))).toBe(true);
  });
});

describe.skipIf(!TEST_DATABASE_URL)('importMaqam (Postgres integration)', () => {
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

  it('imports MAQAM words, verified lemmas, and knowledge graph idempotently', async () => {
    const first = await importMaqam({
      db: t.db,
      maqamText: MINI_MAQAM,
      qf: fakeQf(),
      datasetVersion: '1.0',
      chapters: [1],
    });
    expect(first).toMatchObject({ words: 4, roots: 3, lemmas: 4, unmatched: 0 });

    const word = (
      await t.db.asService((q) => q.query(`select * from quran_words where location = '1:1:1'`))
    ).rows[0];
    expect(word).toMatchObject({
      root: 'سمو',
      lemma: 'ٱسْم',
      wazn: 'فِعْل',
      dataset_source: 'MAQAM',
      dataset_version: '1.0',
    });

    const lemma = (
      await t.db.asService((q) => q.query(`select * from quran_lemmas where lemma = 'رَحِيم'`))
    ).rows[0];
    expect(lemma).toMatchObject({
      root: 'رحم',
      verification_status: 'verified',
      dataset_source: 'MAQAM',
      occurrence_count: 1,
    });

    // Safe to re-run
    await importMaqam({
      db: t.db,
      maqamText: MINI_MAQAM,
      qf: fakeQf(),
      datasetVersion: '1.0',
      chapters: [1],
    });
    expect(await count('quran_words')).toBe(4);
    expect(await count('knowledge_nodes')).toBe(first.knowledgeNodes);
  });
});
