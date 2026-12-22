/**
 * Classical Arabic Teacher Engine HTTP routes (ADR 0008, amended by ADR 0009).
 *
 * Every Arabic word a Learner sees is drawn by the app from Quran Foundation by its location
 * (QCF V2 Mushaf glyphs, or Uthmani text). These routes send locations and verse keys, never
 * Arabic text or glosses of their own.
 *
 * Learner endpoints (authenticated + RLS + offline_replay_events idempotency):
 *   - GET  /v1/learners/:id/teacher/feed
 *   - PATCH /v1/learners/:id/teacher/prefs
 *   - GET  /v1/learners/:id/teacher/session
 *   - POST /v1/learners/:id/teacher/session/complete
 *   - GET  /v1/learners/:id/teacher/comprehension-page/:page
 *   - POST /v1/learners/:id/teacher/frontier/queue-word
 *   - POST /v1/learners/:id/teacher/slate
 *
 * Labs (registered only when `labs` is set, never in production until reviewed, ADR 0009):
 *   - GET /v1/teacher/guest-sample, /v1/teacher/arabic-lab, /v1/teacher/pack/:trackId
 *   - GET /v1/learners/:id/teacher/sarf/:root, ayah-syntax/:verseKey, hausa-cognate/:root
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { literal, readTogether, type Db, type Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import {
  currentSchedulerVersion,
  scheduleWordReview,
  type StoredWordCard,
} from '../progress/fsrs.js';
import { withReplay } from '../progress/replay.js';
import type { MaqamClitic } from '../roots/maqam.js';
import {
  buildAyahSession,
  currentBeside,
  isJourneyAyah,
  JOURNEY_CHAPTER,
  journeyStates,
  journeySurahs,
  buildInductiveSession,
  JUZ_AMMA_CHAPTERS,
  PRAYER_SURAH_CHAPTERS,
  resolveFocusChapters,
  selectNextFrontierTarget,
  type FrontierAyah,
  type NodeMeta,
} from './ayahFrontier.js';
import {
  computeRetrievability,
  fadingLevelFor,
  resolveTerminologyMode,
  type FadingLevel,
  type FocusTrackType,
} from './knowledgeGraph.js';
import { buildSarfForge, buildWordDissector, type AttestedRootWord } from './sarfForge.js';
import {
  ARABIC_LAB_MINIMAL_PAIRS,
  buildFragmentSnapItems,
  buildIrabSwitchboardTasks,
  type VerifiedFragmentRow,
} from './layer3and4.js';
import type { ConsensusStatus, FragmentType } from './fragmentDrafter.js';

export interface TeacherPublicDeps {
  db?: Db | null;
  /** Register the unreviewed labs routes (TEACHER_LABS=1). Off by default. */
  labs?: boolean;
}

export interface TeacherLearnerDeps {
  db: Db;
  now?: () => Date;
  /** Register the unreviewed labs routes (TEACHER_LABS=1). Off by default. */
  labs?: boolean;
}

/**
 * quran_words rows come from the Quranic Arabic Corpus (GNU GPL) and, where a server has imported
 * it, from MAQAM (CC BY 4.0). No row records which, so nothing here claims a single licence.
 */
const MORPHOLOGY_ATTRIBUTION =
  'Quranic Arabic Corpus (corpus.quran.com, © Kais Dukes, GNU GPL) and, where imported, the MAQAM Quranic Corpus (CAMeL Lab, NYU Abu Dhabi, CC BY 4.0)';

/** Zero-sign-up offline-capable "Taste of Al-Fatihah" (1:1-1:2) interactive sample for Guests. */
export const GUEST_TASTE_SAMPLE = {
  id: 'guest-taste-fatihah',
  attribution: MORPHOLOGY_ATTRIBUTION,
  verseKeys: ['1:1', '1:2'],
  target: {
    nodeId: 'l2:root:رحم',
    arabicLabel: 'ر ح م',
    layer: 2 as const,
    nodeType: 'root',
    gloss: 'mercy, compassion',
    root: 'رحم',
    wazn: 'فَعِيل',
  },
  sarfPreview: {
    root: 'رحم',
    radicals: ['ر', 'ح', 'م'],
    attestedPatterns: [
      {
        wazn: 'فَعْلَان',
        formLabel: 'adjective (vast/overwhelming)',
        lemma: 'رَحْمَٰن',
        sampleArabic: 'ٱلرَّحْمَـٰنِ',
        sampleVerseKey: '1:1',
        sampleGloss: 'the Most Gracious',
      },
      {
        wazn: 'فَعِيل',
        formLabel: 'adjective (constant/enduring)',
        lemma: 'رَحِيم',
        sampleArabic: 'ٱلرَّحِيمِ',
        sampleVerseKey: '1:1',
        sampleGloss: 'the Most Merciful',
      },
    ],
  },
  lensPreview: [
    { location: '1:1:1', fadingLevel: 1 as FadingLevel, clitics: ['بِـ'], lemma: 'ٱسْم' },
    { location: '1:1:2', fadingLevel: 2 as FadingLevel, clitics: [], lemma: 'ٱللَّه' },
    { location: '1:1:3', fadingLevel: 1 as FadingLevel, clitics: ['ٱلْـ'], lemma: 'رَحْمَٰن' },
    { location: '1:1:4', fadingLevel: 1 as FadingLevel, clitics: ['ٱلْـ'], lemma: 'رَحِيم' },
  ],
};

function resolvePackChapters(trackId: string): number[] | null {
  if (trackId === 'prayer_surahs') return [...PRAYER_SURAH_CHAPTERS];
  if (trackId === 'juz_amma') return [...JUZ_AMMA_CHAPTERS];
  const m = /^surah-(\d{1,3})$/.exec(trackId);
  if (m) {
    const ch = Number(m[1]);
    if (ch >= 1 && ch <= 114) return [ch];
  }
  return null;
}

export async function teacherPublicRoutes(app: FastifyInstance, deps: TeacherPublicDeps) {
  // Labs only: the guest sample and Arabic Lab carry hand-typed Arabic and glosses, and the
  // pack has no sign-in and no 7-day refresh of Quran Foundation data (ADR 0009).
  if (!deps.labs) return;

  app.get('/teacher/guest-sample', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=3600');
    return GUEST_TASTE_SAMPLE;
  });

  app.get('/teacher/arabic-lab', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=86400');
    return { pairs: ARABIC_LAB_MINIMAL_PAIRS };
  });

  app.get('/teacher/pack/:trackId', async (req, reply) => {
    const { trackId } = parseInput(
      app,
      z.object({ trackId: z.string().min(1).max(40) }),
      req.params,
    );
    const chapters = resolvePackChapters(trackId);
    if (!chapters) throw app.httpErrors.badRequest('Unknown Focus Track pack');
    if (!deps.db) throw app.httpErrors.serviceUnavailable('Morphology database unavailable');

    const payload = await deps.db.asService(async (q) => {
      const { rows: words } = await q.query<{
        location: string;
        chapter: number;
        verse: number;
        position: number;
        root: string | null;
        lemma: string | null;
        pos: string;
        form_label: string;
        wazn: string | null;
        verb_form: string | null;
        clitics: unknown;
      }>(
        `select location, chapter, verse, position, root, lemma, pos, form_label,
                wazn, verb_form, clitics
           from quran_words
          where chapter = any($1::int[])
          order by chapter, verse, position`,
        [chapters],
      );

      const { rows: nodes } = await q.query<{
        id: string;
        layer: number;
        node_type: string;
        arabic_label: string;
        child_label_key: string;
        classical_label_key: string;
        corpus_occurrences: number;
      }>(
        `select distinct kn.id, kn.layer, kn.node_type, kn.arabic_label,
                kn.child_label_key, kn.classical_label_key, kn.corpus_occurrences
           from word_knowledge_nodes wkn
           join quran_words qw on qw.location = wkn.location
           join knowledge_nodes kn on kn.id = wkn.node_id
          where qw.chapter = any($1::int[])
          order by kn.layer, kn.corpus_occurrences desc`,
        [chapters],
      );

      return {
        trackId,
        attribution: MORPHOLOGY_ATTRIBUTION,
        chapters,
        words,
        nodes,
      };
    });

    void reply.header('cache-control', 'no-store');
    return payload;
  });
}

/**
 * Who the Learner is to the teacher. Its four reads, and any `extra` statements the caller has for
 * the same Learner, go to the database in one trip; `extra` holds the results of those, in order.
 */
async function loadLearnerContext(
  app: FastifyInstance,
  q: Queryable,
  learnerId: string,
  extra: readonly string[] = [],
) {
  const who = literal(learnerId);
  const [learnerRes, prefRes, hifzRes, portionRes, ...extraRes] = await readTogether(q, [
    `select id, age_band from learners where id = ${who}`,
    `select focus_track_type, focus_chapter, show_classical_terms, comprehension_lens_in_reader
       from learner_teacher_prefs
      where learner_id = ${who}`,
    // The surah of the Hifz Focus Track: the one the Learner is memorizing now (an ayah in
    // `learning`, most recently touched), else the last one they worked on.
    `select chapter from ayah_progress
      where learner_id = ${who}
      order by (status = 'learning') desc, updated_at desc
      limit 1`,
    // The surah of the Daily Portion Focus Track: where the Learner's reading position is.
    `select position from daily_portion_settings where learner_id = ${who}`,
    ...extra,
  ]);
  const rows = learnerRes!.rows as { id: string; age_band: string }[];
  if (!rows[0]) throw app.httpErrors.notFound('Profile not found');

  const prefRows = prefRes!.rows as {
    focus_track_type: FocusTrackType;
    focus_chapter: number | null;
    show_classical_terms: boolean;
    comprehension_lens_in_reader: boolean;
  }[];
  const prefs = prefRows[0] ?? {
    focus_track_type: 'prayer_surahs' as FocusTrackType,
    focus_chapter: null,
    show_classical_terms: false,
    comprehension_lens_in_reader: false,
  };
  const hifzRows = hifzRes!.rows as { chapter: number }[];
  const portionRows = portionRes!.rows as { position: string | null }[];
  const portionChapter = Number(portionRows[0]?.position?.split(':')[0] ?? NaN);

  return {
    ageBand: rows[0].age_band,
    terminologyMode: resolveTerminologyMode(rows[0].age_band, prefs.show_classical_terms),
    prefs,
    hifzChapter: hifzRows[0]?.chapter ?? null,
    dailyPortionChapter: Number.isInteger(portionChapter) ? portionChapter : null,
    extra: extraRes,
  };
}

/** The chapters of the Learner's Focus Track, or the one chapter the session asked for. */
function focusChaptersFor(
  ctx: Awaited<ReturnType<typeof loadLearnerContext>>,
  chapter?: number,
): number[] {
  if (chapter) return [chapter];
  return resolveFocusChapters({
    focusTrackType: ctx.prefs.focus_track_type,
    focusChapter: ctx.prefs.focus_chapter,
    hifzChapter: ctx.hifzChapter,
    dailyPortionChapter: ctx.dailyPortionChapter,
  });
}

async function loadLearnerMasteryMap(
  q: Queryable,
  learnerId: string,
  today: string,
): Promise<{
  masteryByNode: Map<string, number>;
  cardsByNode: Map<string, StoredWordCard & { learningState?: string }>;
}> {
  const { rows } = await q.query(masterySql(literal(learnerId)));
  return masteryFromRows(rows as MasteryRow[], today);
}

interface MasteryRow {
  lemma: string;
  learning_state: string;
  stability: number | null;
  difficulty: number | null;
  fsrs_state: number | null;
  scheduled_days: number | null;
  reps: number;
  lapses: number;
  last_reviewed_at: string | null;
  last_reviewed_on: string | null;
  due_on: string | null;
}

/** The Learner's word cards; `who` is the learner id as an escaped literal. */
const masterySql = (who: string) =>
  `select lemma, learning_state, stability, difficulty, fsrs_state, scheduled_days,
          reps, lapses, last_reviewed_at,
          to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
          to_char(next_review_at, 'YYYY-MM-DD') as due_on
     from user_vocab_records
    where learner_id = ${who}`;

function masteryFromRows(vocabRows: readonly MasteryRow[], today: string) {
  const masteryByNode = new Map<string, number>();
  const cardsByNode = new Map<string, StoredWordCard & { learningState?: string }>();
  for (const r of vocabRows) {
    const card: StoredWordCard & { learningState?: string } = {
      stability: r.stability === null ? null : Number(r.stability),
      difficulty: r.difficulty === null ? null : Number(r.difficulty),
      fsrs_state: r.fsrs_state,
      scheduled_days: r.scheduled_days,
      reps: r.reps,
      lapses: r.lapses,
      last_reviewed_at: r.last_reviewed_at,
      last_reviewed_on: r.last_reviewed_on,
      due_on: r.due_on,
      learningState: r.learning_state,
    };
    const score =
      computeRetrievability(card, today) ||
      (r.learning_state === 'mastered'
        ? 0.95
        : r.learning_state === 'established'
          ? 0.85
          : r.learning_state === 'developing'
            ? 0.7
            : r.learning_state === 'learning'
              ? 0.45
              : 0);
    const id = `l2:lemma:${r.lemma}`;
    masteryByNode.set(id, score);
    cardsByNode.set(id, card);
  }

  return { masteryByNode, cardsByNode };
}

/** The Fātiḥah ayat this Learner has finished on the journey. */
async function loadJourneyDone(q: Queryable, learnerId: string): Promise<Set<string>> {
  const { rows } = await q.query<{ verse_key: string }>(
    'select verse_key from learner_ayah_journey where learner_id = $1',
    [learnerId],
  );
  return new Set(rows.map((r) => r.verse_key));
}

/**
 * The Focus Track's ayahs, word by word. Only lemmas are taught and reviewed (ADR 0009), so a
 * word's one core node is its lemma; a word with no lemma (a pronoun such as هُوَ) has none and
 * stays out of coverage.
 */
async function loadFocusTrackAyahs(
  q: Queryable,
  chapters: readonly number[],
): Promise<{ ayahs: FrontierAyah[]; nodeMeta: Map<string, NodeMeta> }> {
  const { rows } = await q.query<{
    location: string;
    chapter: number;
    verse: number;
    position: number;
    lemma: string | null;
    root: string | null;
    wazn: string | null;
    pos: string;
    gloss: string | null;
  }>(
    `select location, chapter, verse, position, lemma, root, wazn, pos, gloss
       from quran_words
      where chapter = any($1::int[])
      order by chapter, verse, position`,
    [chapters],
  );

  const byVerse = new Map<string, FrontierAyah>();
  const nodeIds = new Set<string>();
  for (const r of rows) {
    const verseKey = `${r.chapter}:${r.verse}`;
    let ayah = byVerse.get(verseKey);
    if (!ayah) {
      ayah = { verseKey, chapter: r.chapter, verse: r.verse, tokens: [] };
      byVerse.set(verseKey, ayah);
    }
    const core = r.lemma ? [`l2:lemma:${r.lemma}`] : [];
    for (const id of core) nodeIds.add(id);
    ayah.tokens.push({
      location: r.location,
      gloss: r.gloss,
      lemma: r.lemma,
      root: r.root,
      wazn: r.wazn,
      pos: r.pos,
      coreNodeIds: core,
    });
  }

  const nodeMeta = new Map<string, NodeMeta>();
  if (nodeIds.size > 0) {
    const { rows: metaRows } = await q.query<{
      id: string;
      layer: number;
      node_type: string;
      arabic_label: string;
      corpus_occurrences: number;
    }>(
      `select id, layer, node_type, arabic_label, corpus_occurrences
         from knowledge_nodes
        where id = any($1::text[])`,
      [[...nodeIds]],
    );
    for (const m of metaRows) {
      nodeMeta.set(m.id, {
        id: m.id,
        layer: m.layer as 1 | 2 | 3 | 4,
        nodeType: m.node_type,
        arabicLabel: m.arabic_label,
        corpusOccurrences: m.corpus_occurrences,
      });
    }
  }

  return { ayahs: [...byVerse.values()], nodeMeta };
}

type FocusTrack = Awaited<ReturnType<typeof loadFocusTrackAyahs>>;
const FOCUS_TRACK_TTL_MS = 10 * 60_000;
const focusTracks = new WeakMap<Db, Map<string, { at: number; track: FocusTrack }>>();

/**
 * A Focus Track's words and their nodes are the Quran corpus: the same for every Learner and
 * changed only by an import. Kept in memory for ten minutes, so the feed and a session do not
 * read a whole surah from the database on every request. An empty answer is not kept.
 */
async function focusTrackAyahs(db: Db, chapters: readonly number[]): Promise<FocusTrack> {
  let kept = focusTracks.get(db);
  if (!kept) focusTracks.set(db, (kept = new Map()));
  const key = chapters.join(',');
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < FOCUS_TRACK_TTL_MS) return hit.track;
  const track = await db.asService((q) => loadFocusTrackAyahs(q, chapters));
  if (track.ayahs.length > 0) kept.set(key, { at: Date.now(), track });
  return track;
}

export async function teacherLearnerRoutes(app: FastifyInstance, deps: TeacherLearnerDeps) {
  const { db } = deps;
  const nowFn = deps.now ?? (() => new Date());
  const learnerParams = z.object({ id: z.uuid() });

  app.get('/learners/:id/teacher/feed', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const today = nowFn().toISOString().slice(0, 10);

    const learnerData = await db.asUser(user.id, async (q) => {
      const who = literal(id);
      // Everything the feed reads about the Learner, in one trip to the database.
      const ctx = await loadLearnerContext(app, q, id, [
        masterySql(who),
        `select lemma from learner_queued_words where learner_id = ${who} order by queued_at asc`,
        // The oldest ayah written on an earlier day and not yet washed.
        `select verse_key, to_char(written_on, 'YYYY-MM-DD') as written_on
           from learner_slate
          where learner_id = ${who} and washed_on is null and written_on < ${literal(today)}::date
          order by written_on asc, verse_key asc
          limit 1`,
      ]);
      const chapters = focusChaptersFor(ctx);
      const [masteryRes, queuedRes, slateRes] = ctx.extra as unknown as [
        { rows: MasteryRow[] },
        { rows: { lemma: string }[] },
        { rows: { verse_key: string; written_on: string }[] },
      ];
      const { masteryByNode } = masteryFromRows(masteryRes.rows, today);

      const slateRow = slateRes.rows[0];
      return {
        ctx,
        chapters,
        masteryByNode,
        queuedLemmas: queuedRes.rows.map((r) => r.lemma),
        slate: slateRow ? { verseKey: slateRow.verse_key, writtenOn: slateRow.written_on } : null,
      };
    });

    const { ayahs, nodeMeta } = await focusTrackAyahs(db, learnerData.chapters);

    const { ctx, chapters, masteryByNode, queuedLemmas, slate } = learnerData;
    const nextTarget = selectNextFrontierTarget({
      ayahs,
      masteryByNode,
      nodeMeta,
      queuedLemmas,
    });

    // Coverage counts words that have a lemma; the due count lives in Review alone (ADR 0002).
    let totalTokens = 0;
    let knownTokens = 0;
    for (const a of ayahs) {
      for (const t of a.tokens) {
        if (t.coreNodeIds.length === 0) continue;
        totalTokens += 1;
        if (t.coreNodeIds.every((nid) => (masteryByNode.get(nid) ?? 0) >= 0.65)) {
          knownTokens += 1;
        }
      }
    }

    return {
      prefs: ctx.prefs,
      terminologyMode: ctx.terminologyMode,
      focusChapters: chapters,
      coverage: {
        knownTokens,
        totalTokens,
        percent: totalTokens > 0 ? Math.round((knownTokens / totalTokens) * 100) : 0,
      },
      queuedWordCount: queuedLemmas.length,
      nextTarget,
      /** An ayah to read back from memory, offered and never required. */
      slate,
    };
  });

  app.patch('/learners/:id/teacher/prefs', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        focusTrackType: z
          .enum(['prayer_surahs', 'juz_amma', 'hifz_current', 'daily_portion', 'custom_surah'])
          .optional(),
        focusChapter: z.number().int().min(1).max(114).nullable().optional(),
        showClassicalTerms: z.boolean().optional(),
        comprehensionLensInReader: z.boolean().optional(),
      }),
      req.body,
    );

    return db.asUser(user.id, async (q) => {
      const ctx = await loadLearnerContext(app, q, id);
      const nextTrack = body.focusTrackType ?? ctx.prefs.focus_track_type;
      const nextChapter =
        body.focusChapter !== undefined ? body.focusChapter : ctx.prefs.focus_chapter;
      if (nextTrack === 'custom_surah' && !nextChapter) {
        throw app.httpErrors.badRequest(
          'focusChapter is required when focusTrackType is custom_surah',
        );
      }
      const nextClassical =
        ctx.ageBand === 'under_13'
          ? false
          : (body.showClassicalTerms ?? ctx.prefs.show_classical_terms);
      const nextLens = body.comprehensionLensInReader ?? ctx.prefs.comprehension_lens_in_reader;

      await q.query(
        `insert into learner_teacher_prefs
           (learner_id, focus_track_type, focus_chapter, show_classical_terms, comprehension_lens_in_reader, updated_at)
         values ($1, $2, $3, $4, $5, now())
         on conflict (learner_id) do update set
           focus_track_type = excluded.focus_track_type,
           focus_chapter = excluded.focus_chapter,
           show_classical_terms = excluded.show_classical_terms,
           comprehension_lens_in_reader = excluded.comprehension_lens_in_reader,
           updated_at = now()`,
        [id, nextTrack, nextChapter, nextClassical, nextLens],
      );

      return {
        prefs: {
          focus_track_type: nextTrack,
          focus_chapter: nextChapter,
          show_classical_terms: nextClassical,
          comprehension_lens_in_reader: nextLens,
        },
        terminologyMode: resolveTerminologyMode(ctx.ageBand, nextClassical),
      };
    });
  });

  app.get('/learners/:id/teacher/session', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const qs = parseInput(
      app,
      z.object({
        chapter: z.coerce.number().int().min(1).max(114).optional(),
        /** An ayah of the journey (ADR 0010, 0029): teach this ayah, in its turn. */
        verseKey: z.string().refine(isJourneyAyah).optional(),
      }),
      req.query,
    );
    const today = nowFn().toISOString().slice(0, 10);

    if (qs.verseKey) {
      const verseKey = qs.verseKey;
      const learner = await db.asUser(user.id, async (q) => {
        const ctx = await loadLearnerContext(app, q, id);
        const [{ masteryByNode }, done] = await Promise.all([
          loadLearnerMasteryMap(q, id, today),
          loadJourneyDone(q, id),
        ]);
        return { ctx, masteryByNode, done };
      });
      // An ayah already done may be sat again; a later one waits its turn.
      if (!learner.done.has(verseKey) && verseKey !== currentBeside(learner.done, verseKey)) {
        throw app.httpErrors.conflict('journey_out_of_order');
      }
      // A three-ayah surah has too few words for wrong answers of its own, so Al-Fātiḥah lends some.
      const chapter = Number(verseKey.split(':')[0]);
      const { ayahs: loaded, nodeMeta } = await db.asService((q) =>
        loadFocusTrackAyahs(q, [...new Set([chapter, JOURNEY_CHAPTER])]),
      );
      const ayahs = [
        ...loaded.filter((a) => a.chapter === chapter),
        ...loaded.filter((a) => a.chapter !== chapter),
      ];
      const ayah = ayahs.find((a) => a.verseKey === verseKey);
      if (!ayah) throw app.httpErrors.notFound('Unknown ayah');
      return {
        verseKey,
        session: buildAyahSession({
          verseKey,
          ayah,
          distractorAyahs: ayahs,
          masteryByNode: learner.masteryByNode,
          nodeMeta,
          terminologyMode: learner.ctx.terminologyMode,
        }),
      };
    }

    const learnerData = await db.asUser(user.id, async (q) => {
      const ctx = await loadLearnerContext(app, q, id);
      const chapters = focusChaptersFor(ctx, qs.chapter);
      const [{ masteryByNode }, queuedRes] = await Promise.all([
        loadLearnerMasteryMap(q, id, today),
        q.query<{ lemma: string }>(
          'select lemma from learner_queued_words where learner_id = $1 order by queued_at asc',
          [id],
        ),
      ]);
      return {
        ctx,
        chapters,
        masteryByNode,
        queuedLemmas: queuedRes.rows.map((r) => r.lemma),
      };
    });

    const { ayahs, nodeMeta } = await focusTrackAyahs(db, learnerData.chapters);

    const target = selectNextFrontierTarget({
      ayahs,
      masteryByNode: learnerData.masteryByNode,
      nodeMeta,
      queuedLemmas: learnerData.queuedLemmas,
    });
    if (!target) {
      return { session: null };
    }

    return {
      session: buildInductiveSession({
        target,
        ayahs,
        terminologyMode: learnerData.ctx.terminologyMode,
      }),
    };
  });

  /**
   * Records an Ayah Lesson. The app sends one result per drilled word (each a real occurrence of
   * the target lemma); the lemma gets one Review rating, Good when every word was right, Again
   * otherwise. `request_id` is required so an offline replay is never counted twice. A lesson
   * with no drills is never sent, because nothing was tested.
   */
  app.post('/learners/:id/teacher/session/complete', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        request_id: z.uuid(),
        targetNodeId: z
          .string()
          .regex(/^l2:lemma:.+$/)
          .max(120),
        verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
        results: z
          .array(
            z.object({
              location: z.string().regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/),
              correct: z.boolean(),
            }),
          )
          .min(1)
          .max(10),
      }),
      req.body,
    );
    const lemma = body.targetNodeId.slice('l2:lemma:'.length);
    const locations = [...new Set(body.results.map((r) => r.location))];
    if (locations.length !== body.results.length) {
      throw app.httpErrors.badRequest('Each word may be graded once');
    }
    const { rows: occurrences } = await db.asService((q) =>
      q.query<{ location: string }>(
        'select location from quran_words where location = any($1::text[]) and lemma = $2',
        [locations, lemma],
      ),
    );
    if (occurrences.length !== locations.length) {
      throw app.httpErrors.badRequest(
        'Every graded word must be an occurrence of the target lemma',
      );
    }
    const passed = body.results.every((r) => r.correct);
    const correctCount = body.results.filter((r) => r.correct).length;
    const today = nowFn().toISOString().slice(0, 10);

    const outcome = await db.asUser(user.id, async (q) => {
      await loadLearnerContext(app, q, id);
      return withReplay({
        q,
        learnerId: id,
        requestId: body.request_id,
        endpoint: 'teacher:session-complete',
        mutate: async () => {
          const { cardsByNode } = await loadLearnerMasteryMap(q, id, today);
          const prevCard = cardsByNode.get(body.targetNodeId) ?? null;
          const sched = scheduleWordReview(prevCard, passed ? 'good' : 'again', today);
          const nextState = passed && sched.state === 'mastered' ? 'mastered' : 'learning';
          await q.query(
            `insert into user_vocab_records
               (learner_id, lemma, learning_state, introduced_at, last_reviewed_at, next_review_at,
                total_reviews, correct_reviews, stability, difficulty, fsrs_state, scheduled_days,
                reps, lapses, last_rating, scheduler_version, last_reviewed_on)
             values ($1, $2, $3, now(), now(), ($4::text || 'T00:00:00Z')::timestamptz,
                     1, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::date)
             on conflict (learner_id, lemma) do update set
               learning_state = excluded.learning_state,
               last_reviewed_at = now(),
               next_review_at = excluded.next_review_at,
               total_reviews = user_vocab_records.total_reviews + 1,
               correct_reviews = user_vocab_records.correct_reviews + excluded.correct_reviews,
               stability = excluded.stability,
               difficulty = excluded.difficulty,
               fsrs_state = excluded.fsrs_state,
               scheduled_days = excluded.scheduled_days,
               reps = excluded.reps,
               lapses = excluded.lapses,
               last_rating = excluded.last_rating,
               scheduler_version = excluded.scheduler_version,
               last_reviewed_on = excluded.last_reviewed_on`,
            [
              id,
              lemma,
              nextState,
              sched.due_on,
              passed ? 1 : 0,
              sched.stability,
              sched.difficulty,
              sched.fsrs_state,
              sched.scheduled_days,
              sched.reps,
              sched.lapses,
              sched.last_rating,
              currentSchedulerVersion(),
              today,
            ],
          );
          await q.query('delete from learner_queued_words where learner_id = $1 and lemma = $2', [
            id,
            lemma,
          ]);
          return {
            targetNodeId: body.targetNodeId,
            passed,
            correct: correctCount,
            total: body.results.length,
            dueOn: sched.due_on,
          };
        },
      });
    });

    return reply.code(outcome.replayed ? 200 : 201).send(outcome.value);
  });

  /**
   * The slate (lawḥ, ADR 0009). `write`: the Learner has just read an ayah back in a lesson, so it
   * goes on their slate (or back on it). `recall`: on a later day they read it back from memory;
   * a clean reading washes it, any slip keeps it for another day. Nothing here touches Review, and
   * the slate never blocks a lesson.
   */
  app.post('/learners/:id/teacher/slate', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        request_id: z.uuid(),
        verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
        kind: z.enum(['write', 'recall']),
        clean: z.boolean(),
      }),
      req.body,
    );
    const [chapter, verse] = body.verseKey.split(':').map(Number) as [number, number];
    const { rows: exists } = await db.asService((q) =>
      q.query<{ one: number }>(
        'select 1 as one from quran_words where chapter = $1 and verse = $2 limit 1',
        [chapter, verse],
      ),
    );
    if (exists.length === 0) throw app.httpErrors.badRequest('Unknown ayah');
    const today = nowFn().toISOString().slice(0, 10);

    const outcome = await db.asUser(user.id, async (q) => {
      await loadLearnerContext(app, q, id);
      return withReplay({
        q,
        learnerId: id,
        requestId: body.request_id,
        endpoint: `teacher:slate-${body.kind}`,
        mutate: async () => {
          if (body.kind === 'write') {
            await q.query(
              `insert into learner_slate (learner_id, verse_key, written_on)
               values ($1, $2, $3::date)
               on conflict (learner_id, verse_key) do update set
                 written_on = excluded.written_on, washed_on = null, recall_attempts = 0`,
              [id, body.verseKey, today],
            );
            return { verseKey: body.verseKey, onSlate: true, washed: false };
          }
          const { rows } = await q.query<{ washed_on: string | null }>(
            `update learner_slate
                set recall_attempts = recall_attempts + 1,
                    washed_on = case when $3 then $4::date else washed_on end
              where learner_id = $1 and verse_key = $2 and washed_on is null
              returning washed_on`,
            [id, body.verseKey, body.clean, today],
          );
          if (rows.length === 0) throw app.httpErrors.notFound('That ayah is not on the slate');
          const washed = rows[0]!.washed_on !== null;
          return { verseKey: body.verseKey, onSlate: !washed, washed };
        },
      });
    });

    return reply.code(outcome.replayed ? 200 : 201).send(outcome.value);
  });

  /**
   * The Fātiḥah journey (ADR 0010): which of Al-Fātiḥah's seven ayat this Learner has sat with
   * the Malam and read back. Only references are sent; the app draws the page from the Mushaf.
   * `surahs` is where they stand in the prayer surahs that follow (ADR 0029); `ayahs` and
   * `current` stay Al-Fātiḥah's alone, because app versions already installed read them so.
   */
  app.get('/learners/:id/teacher/journey', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    return db.asUser(user.id, async (q) => {
      const who = literal(id);
      // The ownership check and the journey rows in one trip.
      const [own, journey] = await readTogether(q, [
        `select 1 from learners where id = ${who}`,
        `select verse_key, completed_at from learner_ayah_journey where learner_id = ${who}`,
      ]);
      if (own!.rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
      const rows = journey!.rows as { verse_key: string; completed_at: Date }[];
      const doneAt = new Map(rows.map((r) => [r.verse_key, r.completed_at.toISOString()]));
      const done = new Set(doneAt.keys());
      const { ayahs, current } = journeyStates(done);
      const dated = (list: typeof ayahs) =>
        list.map((a) => ({ ...a, completedAt: doneAt.get(a.verseKey) ?? null }));
      return {
        chapter: JOURNEY_CHAPTER,
        ayahs: dated(ayahs),
        current,
        surahs: journeySurahs(done).map((s) => ({ ...s, ayahs: dated(s.ayahs) })),
      };
    });
  });

  /**
   * Marks an ayah of the journey done, after its read-back. Only the current ayah (or one already
   * done, which changes nothing) may be marked, so the page is dyed in order. Safe to replay.
   */
  app.post('/learners/:id/teacher/journey/ayah-done', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        request_id: z.uuid(),
        verseKey: z.string().refine(isJourneyAyah),
      }),
      req.body,
    );
    const outcome = await db.asUser(user.id, async (q) => {
      await loadLearnerContext(app, q, id);
      return withReplay({
        q,
        learnerId: id,
        requestId: body.request_id,
        endpoint: 'teacher:journey-ayah-done',
        mutate: async () => {
          const done = await loadJourneyDone(q, id);
          if (!done.has(body.verseKey)) {
            if (currentBeside(done, body.verseKey) !== body.verseKey) {
              throw app.httpErrors.conflict('journey_out_of_order');
            }
            await q.query(
              `insert into learner_ayah_journey (learner_id, verse_key) values ($1, $2)
               on conflict (learner_id, verse_key) do nothing`,
              [id, body.verseKey],
            );
            done.add(body.verseKey);
          }
          return {
            verseKey: body.verseKey,
            done: true,
            current: currentBeside(done, body.verseKey),
          };
        },
      });
    });
    return reply.code(outcome.replayed ? 200 : 201).send(outcome.value);
  });

  app.get('/learners/:id/teacher/comprehension-page/:page', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const { page } = parseInput(
      app,
      z.object({ page: z.coerce.number().int().min(1).max(604) }),
      req.params,
    );
    const qs = parseInput(
      app,
      z.object({
        locations: z.string().max(4000).optional(),
        chapter: z.coerce.number().int().min(1).max(114).optional(),
      }),
      req.query,
    );
    const today = nowFn().toISOString().slice(0, 10);

    const { cardsByNode } = await db.asUser(user.id, async (q) => {
      await loadLearnerContext(app, q, id);
      return loadLearnerMasteryMap(q, id, today);
    });

    const locList = (qs.locations ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{1,3}:\d{1,3}:\d{1,3}$/.test(s));

    const wordRows = await db.asService(async (q) => {
      if (locList.length > 0) {
        return (
          await q.query<{
            location: string;
            lemma: string | null;
            root: string | null;
            wazn: string | null;
            clitics: unknown;
          }>(
            `select location, lemma, root, wazn, clitics
               from quran_words
              where location = any($1::text[])
              order by chapter, verse, position`,
            [locList],
          )
        ).rows;
      }
      const ch = qs.chapter ?? (page === 1 ? 1 : null);
      if (ch !== null) {
        return (
          await q.query<{
            location: string;
            lemma: string | null;
            root: string | null;
            wazn: string | null;
            clitics: unknown;
          }>(
            `select location, lemma, root, wazn, clitics
               from quran_words
              where chapter = $1
              order by chapter, verse, position`,
            [ch],
          )
        ).rows;
      }
      return [];
    });

    const words = wordRows.map((w) => {
      const nodeId = w.lemma ? `l2:lemma:${w.lemma}` : null;
      const card = nodeId ? (cardsByNode.get(nodeId) ?? null) : null;
      const retrievability = computeRetrievability(card, today);
      const level = fadingLevelFor({
        retrievability,
        reps: card?.reps ?? 0,
        learningState: card?.learningState,
      });
      return {
        location: w.location,
        lemma: w.lemma,
        root: w.root,
        wazn: w.wazn,
        clitics: Array.isArray(w.clitics) ? w.clitics : [],
        fadingLevel: level,
      };
    });

    return { page, words };
  });

  app.post('/learners/:id/teacher/frontier/queue-word', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        request_id: z.uuid().optional(),
        lemma: z.string().min(1).max(80),
        sourceLocation: z
          .string()
          .regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/)
          .optional(),
      }),
      req.body,
    );

    const outcome = await db.asUser(user.id, async (q) => {
      await loadLearnerContext(app, q, id);
      return withReplay({
        q,
        learnerId: id,
        requestId: body.request_id,
        endpoint: 'teacher:queue-word',
        mutate: async () => {
          await q.query(
            `insert into learner_queued_words (learner_id, lemma, source_location)
             values ($1, $2, $3)
             on conflict (learner_id, lemma) do update set
               source_location = coalesce(excluded.source_location, learner_queued_words.source_location),
               queued_at = now()`,
            [id, body.lemma, body.sourceLocation ?? null],
          );
          return { queued: true, lemma: body.lemma };
        },
      });
    });

    return reply.code(outcome.replayed ? 200 : 201).send(outcome.value);
  });

  // Labs only (ADR 0009): Sarf Forge and the dissector show non-Mushaf spellings and slices,
  // iʿrāb drafts are not scholar-reviewed, and the Hausa cognates have no named source.
  if (deps.labs) {
    app.get('/learners/:id/teacher/sarf/:root', async (req) => {
      const user = currentUser(req);
      const { id } = parseInput(app, learnerParams, req.params);
      const { root } = parseInput(app, z.object({ root: z.string().min(2).max(16) }), req.params);
      const bareRoot = root.replace(/\s+/g, '');

      await db.asUser(user.id, (q) => loadLearnerContext(app, q, id));

      const { rows } = await db.asService((q) =>
        q.query<{
          location: string;
          chapter: number;
          verse: number;
          imlaei_text: string | null;
          lemma: string | null;
          wazn: string | null;
          verb_form: string | null;
          pos: string;
          form_label: string;
          gloss: string | null;
          clitics: unknown;
        }>(
          `select location, chapter, verse, imlaei_text, lemma, wazn, verb_form, pos, form_label, gloss, clitics
             from quran_words
            where root = $1
            order by chapter, verse, position`,
          [bareRoot],
        ),
      );

      const attested: AttestedRootWord[] = rows
        .filter((r) => Boolean(r.lemma))
        .map((r) => ({
          location: r.location,
          verseKey: `${r.chapter}:${r.verse}`,
          arabic: r.imlaei_text ?? r.lemma ?? '',
          lemma: r.lemma!,
          wazn: r.wazn,
          verbForm: r.verb_form,
          pos: r.pos,
          formLabel: r.form_label,
          gloss: r.gloss,
          clitics: Array.isArray(r.clitics) ? (r.clitics as MaqamClitic[]) : [],
        }));

      const forge = buildSarfForge(bareRoot, attested);
      const dissectSamples = attested
        .filter((w) => w.clitics.length > 0)
        .slice(0, 5)
        .map((w) => buildWordDissector({ ...w, root: bareRoot }));

      return { forge, dissectSamples };
    });

    app.get('/learners/:id/teacher/ayah-syntax/:verseKey', async (req) => {
      const user = currentUser(req);
      const { id } = parseInput(app, learnerParams, req.params);
      const { verseKey } = parseInput(
        app,
        z.object({ verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/) }),
        req.params,
      );

      const ctx = await db.asUser(user.id, (q) => loadLearnerContext(app, q, id));

      const [fragRes, balRes] = await db.asService((q) =>
        Promise.all([
          q.query<{
            id: string;
            verse_key: string;
            start_pos: number;
            end_pos: number;
            fragment_type: FragmentType;
            governor_pos: number | null;
            governed_pos: number | null;
            role_map: Record<string, number>;
            consensus_status: ConsensusStatus;
            ikhtilaf_note: { en?: string; ar?: string; ha?: string } | null;
            scholar_reviewed: boolean;
          }>(
            `select id, verse_key, start_pos, end_pos, fragment_type, governor_pos, governed_pos,
                    role_map, consensus_status, ikhtilaf_note, scholar_reviewed
               from quran_fragments
              where verse_key = $1 and scholar_reviewed = true
              order by start_pos, end_pos`,
            [verseKey],
          ),
          q.query<{
            id: string;
            verse_key: string;
            device_type: string;
            contrast_arabic: string;
            explanation_en: string;
            explanation_ar: string;
            explanation_ha: string;
            consensus_status: ConsensusStatus;
            ikhtilaf_note: { en?: string; ar?: string; ha?: string } | null;
          }>(
            `select id, verse_key, device_type, contrast_arabic,
                    explanation_en, explanation_ar, explanation_ha,
                    consensus_status, ikhtilaf_note
               from balaghah_notes
              where verse_key = $1 and scholar_reviewed = true`,
            [verseKey],
          ),
        ]),
      );

      const verifiedRows: VerifiedFragmentRow[] = fragRes.rows.map((r) => ({
        id: r.id,
        verseKey: r.verse_key,
        startPos: r.start_pos,
        endPos: r.end_pos,
        fragmentType: r.fragment_type,
        governorPos: r.governor_pos,
        governedPos: r.governed_pos,
        roleMap: r.role_map ?? {},
        consensusStatus: r.consensus_status,
        ikhtilafNote: r.ikhtilaf_note,
        scholarReviewed: r.scholar_reviewed,
      }));

      const fragments = buildFragmentSnapItems({
        rows: verifiedRows,
        ageBand: ctx.ageBand,
        terminologyMode: ctx.terminologyMode,
      });
      const switchboardTasks = buildIrabSwitchboardTasks(verifiedRows);
      const balaghah = balRes.rows.filter(
        (b) => ctx.ageBand !== 'under_13' || b.consensus_status === 'unanimous',
      );

      return { verseKey, fragments, switchboardTasks, balaghah };
    });

    app.get('/learners/:id/teacher/hausa-cognate/:root', async (req) => {
      const user = currentUser(req);
      const { id } = parseInput(app, learnerParams, req.params);
      const { root } = parseInput(app, z.object({ root: z.string().min(2).max(16) }), req.params);
      const bareRoot = root.replace(/\s+/g, '');

      await db.asUser(user.id, (q) => loadLearnerContext(app, q, id));

      const { rows } = await db.asService((q) =>
        q.query<{
          root: string;
          hausa_word: string;
          hausa_gloss: string;
          bridge_note_ha: string;
        }>(
          `select root, hausa_word, hausa_gloss, bridge_note_ha
             from hausa_cognates
            where root = $1 and scholar_reviewed = true`,
          [bareRoot],
        ),
      );
      return { cognate: rows[0] ?? null };
    });
  }
}
