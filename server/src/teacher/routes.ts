/**
 * Classical Arabic Teacher Engine HTTP routes (ADR 0007 & ADR 0008).
 *
 * Public endpoints (cacheable):
 *   - GET /v1/teacher/guest-sample
 *   - GET /v1/teacher/pack/:trackId
 *
 * Learner endpoints (authenticated + RLS + offline_replay_events idempotency):
 *   - GET  /v1/learners/:id/teacher/feed
 *   - PATCH /v1/learners/:id/teacher/prefs
 *   - GET  /v1/learners/:id/teacher/session
 *   - POST /v1/learners/:id/teacher/session/complete
 *   - GET  /v1/learners/:id/teacher/sarf/:root
 *   - GET  /v1/learners/:id/teacher/comprehension-page/:page
 *   - POST /v1/learners/:id/teacher/frontier/queue-word
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import {
  currentSchedulerVersion,
  scheduleWordReview,
  type StoredWordCard,
} from '../progress/fsrs.js';
import { withReplay } from '../progress/replay.js';
import type { MaqamClitic } from '../roots/maqam.js';
import {
  buildInductiveSession,
  JUZ_AMMA_CHAPTERS,
  PRAYER_SURAH_CHAPTERS,
  resolveFocusChapters,
  selectNextFrontierTarget,
  type FrontierAyah,
  type NodeMeta,
} from './ayahFrontier.js';
import { ACTIVE_FIRE_ACTIONS, applyFireCredit } from './fire.js';
import {
  computeRetrievability,
  DEFAULT_FIRE_WEIGHTS,
  fadingLevelFor,
  resolveTerminologyMode,
  updateBktMastery,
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
}

export interface TeacherLearnerDeps {
  db: Db;
  now?: () => Date;
}

const MAQAM_ATTRIBUTION =
  'MAQAM Quranic Corpus (CAMeL Lab, NYU Abu Dhabi; ArabicNLP 2026) — CC BY 4.0';

/** Zero-sign-up offline-capable "Taste of Al-Fatihah" (1:1-1:2) interactive sample for Guests. */
export const GUEST_TASTE_SAMPLE = {
  id: 'guest-taste-fatihah',
  attribution: MAQAM_ATTRIBUTION,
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
        gloss: string | null;
        wazn: string | null;
        verb_form: string | null;
        clitics: unknown;
      }>(
        `select location, chapter, verse, position, root, lemma, pos, form_label, gloss,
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
        attribution: MAQAM_ATTRIBUTION,
        license: 'CC-BY-4.0',
        chapters,
        words,
        nodes,
      };
    });

    void reply.header('cache-control', 'public, max-age=86400');
    return payload;
  });
}

async function loadLearnerContext(app: FastifyInstance, q: Queryable, learnerId: string) {
  const { rows } = await q.query<{ id: string; age_band: string }>(
    'select id, age_band from learners where id = $1',
    [learnerId],
  );
  if (!rows[0]) throw app.httpErrors.notFound('Profile not found');

  const { rows: prefRows } = await q.query<{
    focus_track_type: FocusTrackType;
    focus_chapter: number | null;
    show_classical_terms: boolean;
    comprehension_lens_in_reader: boolean;
  }>(
    `select focus_track_type, focus_chapter, show_classical_terms, comprehension_lens_in_reader
       from learner_teacher_prefs
      where learner_id = $1`,
    [learnerId],
  );

  const prefs = prefRows[0] ?? {
    focus_track_type: 'prayer_surahs' as FocusTrackType,
    focus_chapter: null,
    show_classical_terms: false,
    comprehension_lens_in_reader: false,
  };

  return {
    ageBand: rows[0].age_band,
    terminologyMode: resolveTerminologyMode(rows[0].age_band, prefs.show_classical_terms),
    prefs,
  };
}

async function loadLearnerMasteryMap(
  q: Queryable,
  learnerId: string,
  today: string,
): Promise<{
  masteryByNode: Map<string, number>;
  cardsByNode: Map<string, StoredWordCard & { learningState?: string }>;
}> {
  const masteryByNode = new Map<string, number>();
  const cardsByNode = new Map<string, StoredWordCard & { learningState?: string }>();

  const { rows: vocabRows } = await q.query<{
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
  }>(
    `select lemma, learning_state, stability, difficulty, fsrs_state, scheduled_days,
            reps, lapses, last_reviewed_at,
            to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
            to_char(next_review_at, 'YYYY-MM-DD') as due_on
       from user_vocab_records
      where learner_id = $1`,
    [learnerId],
  );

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

  const { rows: skillRows } = await q.query<{
    node_id: string;
    state: string;
    p_mastery: number;
    stability: number | null;
    difficulty: number | null;
    fsrs_state: number | null;
    scheduled_days: number | null;
    reps: number;
    lapses: number;
    last_reviewed_at: string | null;
    last_reviewed_on: string | null;
    due_on: string;
  }>(
    `select node_id, state, p_mastery, stability, difficulty, fsrs_state, scheduled_days,
            reps, lapses, last_reviewed_at,
            to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
            to_char(due_on, 'YYYY-MM-DD') as due_on
       from skill_progress
      where learner_id = $1`,
    [learnerId],
  );

  for (const r of skillRows) {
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
      learningState: r.state,
    };
    const fsrsR = computeRetrievability(card, today);
    masteryByNode.set(r.node_id, Math.max(fsrsR, Number(r.p_mastery)));
    cardsByNode.set(r.node_id, card);
  }

  return { masteryByNode, cardsByNode };
}

async function loadFocusTrackAyahs(
  q: Queryable,
  chapters: readonly number[],
): Promise<{ ayahs: FrontierAyah[]; nodeMeta: Map<string, NodeMeta> }> {
  const { rows } = await q.query<{
    location: string;
    chapter: number;
    verse: number;
    position: number;
    imlaei_text: string | null;
    lemma: string | null;
    root: string | null;
    wazn: string | null;
    pos: string;
    gloss: string | null;
    core_node_ids: string[] | null;
  }>(
    `select qw.location, qw.chapter, qw.verse, qw.position, qw.imlaei_text,
            qw.lemma, qw.root, qw.wazn, qw.pos, qw.gloss,
            array_agg(wkn.node_id) filter (where wkn.is_core) as core_node_ids
       from quran_words qw
       left join word_knowledge_nodes wkn on wkn.location = qw.location
      where qw.chapter = any($1::int[])
      group by qw.location
      order by qw.chapter, qw.verse, qw.position`,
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
    const core = (r.core_node_ids ?? []).filter(Boolean);
    if (core.length === 0 && r.lemma) {
      core.push(`l2:lemma:${r.lemma}`);
    }
    for (const id of core) nodeIds.add(id);
    ayah.tokens.push({
      location: r.location,
      arabic: r.imlaei_text ?? r.lemma ?? '',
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

export async function teacherLearnerRoutes(app: FastifyInstance, deps: TeacherLearnerDeps) {
  const { db } = deps;
  const nowFn = deps.now ?? (() => new Date());
  const learnerParams = z.object({ id: z.uuid() });

  app.get('/learners/:id/teacher/feed', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const today = nowFn().toISOString().slice(0, 10);

    const learnerData = await db.asUser(user.id, async (q) => {
      const ctx = await loadLearnerContext(app, q, id);
      const chapters = resolveFocusChapters({
        focusTrackType: ctx.prefs.focus_track_type,
        focusChapter: ctx.prefs.focus_chapter,
      });

      const [{ masteryByNode }, queuedRes, dueRes] = await Promise.all([
        loadLearnerMasteryMap(q, id, today),
        q.query<{ lemma: string }>(
          'select lemma from learner_queued_words where learner_id = $1 order by queued_at asc',
          [id],
        ),
        q.query<{ cnt: number }>(
          `select (
             (select count(*) from user_vocab_records where learner_id = $1 and next_review_at is not null and next_review_at <= $2::date) +
             (select count(*) from skill_progress where learner_id = $1 and due_on <= $2::date)
           )::int as cnt`,
          [id, today],
        ),
      ]);

      return {
        ctx,
        chapters,
        masteryByNode,
        queuedLemmas: queuedRes.rows.map((r) => r.lemma),
        dueCount: dueRes.rows[0]?.cnt ?? 0,
      };
    });

    const { ayahs, nodeMeta } = await db.asService((q) =>
      loadFocusTrackAyahs(q, learnerData.chapters),
    );

    const { ctx, chapters, masteryByNode, queuedLemmas, dueCount } = learnerData;
    const nextTarget = selectNextFrontierTarget({
      ayahs,
      masteryByNode,
      nodeMeta,
      queuedLemmas,
    });

    let totalTokens = 0;
    let knownTokens = 0;
    const rootFreq = new Map<string, number>();
    for (const a of ayahs) {
      for (const t of a.tokens) {
        totalTokens += 1;
        if (
          t.coreNodeIds.length > 0 &&
          t.coreNodeIds.every((nid) => (masteryByNode.get(nid) ?? 0) >= 0.65)
        ) {
          knownTokens += 1;
        }
        if (t.root) rootFreq.set(t.root, (rootFreq.get(t.root) ?? 0) + 1);
      }
    }
    const spotlightRoot =
      nextTarget?.root ?? [...rootFreq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      prefs: ctx.prefs,
      terminologyMode: ctx.terminologyMode,
      focusChapters: chapters,
      coverage: {
        knownTokens,
        totalTokens,
        percent: totalTokens > 0 ? Math.round((knownTokens / totalTokens) * 100) : 0,
      },
      dueCount,
      queuedWordCount: queuedLemmas.length,
      nextTarget,
      spotlightRoot,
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
      }),
      req.query,
    );
    const today = nowFn().toISOString().slice(0, 10);

    const learnerData = await db.asUser(user.id, async (q) => {
      const ctx = await loadLearnerContext(app, q, id);
      const chapters = qs.chapter
        ? [qs.chapter]
        : resolveFocusChapters({
            focusTrackType: ctx.prefs.focus_track_type,
            focusChapter: ctx.prefs.focus_chapter,
          });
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

    const { ayahs, nodeMeta } = await db.asService((q) =>
      loadFocusTrackAyahs(q, learnerData.chapters),
    );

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
        masteryByNode: learnerData.masteryByNode,
        terminologyMode: learnerData.ctx.terminologyMode,
      }),
    };
  });

  app.post('/learners/:id/teacher/session/complete', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        request_id: z.uuid().optional(),
        targetNodeId: z.string().min(1).max(120),
        verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
        sourceAction: z.enum(ACTIVE_FIRE_ACTIONS).default('ayah_comprehension'),
        passed: z.boolean(),
        prerequisiteNodeIds: z.array(z.string().min(1).max(120)).max(30).default([]),
      }),
      req.body,
    );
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
          const rating = body.passed ? 'good' : 'again';
          const prevCard = cardsByNode.get(body.targetNodeId) ?? null;
          const sched = scheduleWordReview(prevCard, rating, today);
          const schedVersion = currentSchedulerVersion();

          if (body.targetNodeId.startsWith('l2:lemma:')) {
            const lemma = body.targetNodeId.slice('l2:lemma:'.length);
            const nextState = body.passed
              ? sched.state === 'mastered'
                ? 'mastered'
                : 'learning'
              : 'learning';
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
                body.passed ? 1 : 0,
                sched.stability,
                sched.difficulty,
                sched.fsrs_state,
                sched.scheduled_days,
                sched.reps,
                sched.lapses,
                sched.last_rating,
                schedVersion,
                today,
              ],
            );
            await q.query('delete from learner_queued_words where learner_id = $1 and lemma = $2', [
              id,
              lemma,
            ]);
          } else {
            const nodeType = body.targetNodeId.split(':')[1] ?? 'particle';
            const priorP = prevCard ? Math.max(0.1, computeRetrievability(prevCard, today)) : 0.1;
            const nextP = updateBktMastery(priorP, body.passed);
            await q.query(
              `insert into skill_progress
                 (learner_id, node_id, node_type, state, due_on, stability, difficulty, fsrs_state,
                  scheduled_days, reps, lapses, last_rating, scheduler_version, last_reviewed_at,
                  last_reviewed_on, p_mastery, attempts, correct_attempts)
               values ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, now(), $14::date, $15, 1, $16)
               on conflict (learner_id, node_id) do update set
                 state = excluded.state,
                 due_on = excluded.due_on,
                 stability = excluded.stability,
                 difficulty = excluded.difficulty,
                 fsrs_state = excluded.fsrs_state,
                 scheduled_days = excluded.scheduled_days,
                 reps = excluded.reps,
                 lapses = excluded.lapses,
                 last_rating = excluded.last_rating,
                 scheduler_version = excluded.scheduler_version,
                 last_reviewed_at = now(),
                 last_reviewed_on = excluded.last_reviewed_on,
                 p_mastery = excluded.p_mastery,
                 attempts = skill_progress.attempts + 1,
                 correct_attempts = skill_progress.correct_attempts + excluded.correct_attempts`,
              [
                id,
                body.targetNodeId,
                nodeType,
                sched.state,
                sched.due_on,
                sched.stability,
                sched.difficulty,
                sched.fsrs_state,
                sched.scheduled_days,
                sched.reps,
                sched.lapses,
                sched.last_rating,
                schedVersion,
                today,
                nextP,
                body.passed ? 1 : 0,
              ],
            );
          }

          let fireCredited: Array<{ nodeId: string; stabilityAfter: number; dueOnAfter: string }> =
            [];
          if (body.passed && body.prerequisiteNodeIds.length > 0) {
            const prereqs = body.prerequisiteNodeIds
              .filter((nid) => nid !== body.targetNodeId)
              .map((nid) => {
                const card = cardsByNode.get(nid);
                if (!card) return null;
                const kind = nid.split(':')[1] ?? 'lemma';
                return {
                  nodeId: nid,
                  weight: DEFAULT_FIRE_WEIGHTS[kind] ?? 0.25,
                  card,
                };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);

            const fire = applyFireCredit({
              sourceAction: body.sourceAction,
              prerequisites: prereqs,
              today,
            });
            fireCredited = fire.credited.map((c) => ({
              nodeId: c.nodeId,
              stabilityAfter: c.stabilityAfter,
              dueOnAfter: c.dueOnAfter,
            }));

            for (const c of fire.credited) {
              if (c.nodeId.startsWith('l2:lemma:')) {
                const lem = c.nodeId.slice('l2:lemma:'.length);
                await q.query(
                  `update user_vocab_records
                      set stability = $3,
                          scheduled_days = $4,
                          next_review_at = ($5::text || 'T00:00:00Z')::timestamptz,
                          context_score = least(100, context_score + 10)
                    where learner_id = $1 and lemma = $2`,
                  [id, lem, c.stabilityAfter, c.schedule.scheduled_days, c.dueOnAfter],
                );
              } else {
                await q.query(
                  `update skill_progress
                      set stability = $3,
                          scheduled_days = $4,
                          due_on = $5::date
                    where learner_id = $1 and node_id = $2`,
                  [id, c.nodeId, c.stabilityAfter, c.schedule.scheduled_days, c.dueOnAfter],
                );
              }
            }

            if (body.request_id && fireCredited.length > 0) {
              await q.query(
                `insert into fire_credit_events
                   (learner_id, request_id, source_verse_key, source_action, credited_nodes)
                 values ($1, $2, $3, $4, $5::jsonb)
                 on conflict (learner_id, request_id) do nothing`,
                [
                  id,
                  body.request_id,
                  body.verseKey,
                  body.sourceAction,
                  JSON.stringify(fireCredited),
                ],
              );
            }
          }

          return {
            targetNodeId: body.targetNodeId,
            dueOn: sched.due_on,
            fireCredited,
          };
        },
      });
    });

    return reply.code(outcome.replayed ? 200 : 201).send(outcome.value);
  });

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
            gloss: string | null;
          }>(
            `select location, lemma, root, wazn, clitics, gloss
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
            gloss: string | null;
          }>(
            `select location, lemma, root, wazn, clitics, gloss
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
        gloss: w.gloss,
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
