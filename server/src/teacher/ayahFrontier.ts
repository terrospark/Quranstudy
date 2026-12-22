/**
 * Live Ayah-Driven i+1 Curriculum Engine (ADR 0008).
 *
 * Selects the highest-leverage next Quranic node for a Learner's active Focus Track
 * (default: Prayer Surahs -> Juzu' 'Amma, or Learner's Hifz/Daily Portion/Custom Surah)
 * and builds an authentic Inductive Session with zero invented counts.
 *
 * No Arabic text is carried here. A Learner sees only Quran Foundation's Uthmani Mushaf text
 * (QCF V2 glyphs), which the app draws itself from each word `location` (ADR 0009). Only lemma
 * nodes are taught: they are the only nodes the one Review queue schedules (ADR 0002).
 */
import {
  computeAyahCoverage,
  computeTokenMastery,
  type FocusTrackType,
  type TerminologyMode,
} from './knowledgeGraph.js';

export const PRAYER_SURAH_CHAPTERS = [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114] as const;
export const JUZ_AMMA_CHAPTERS = Array.from({ length: 37 }, (_, i) => 78 + i);

export interface FrontierToken {
  location: string;
  /** Used only to tell answers apart; the Learner sees Quran Foundation's live gloss. */
  gloss: string | null;
  lemma: string | null;
  root: string | null;
  wazn: string | null;
  pos: string;
  coreNodeIds: string[];
}

export interface FrontierAyah {
  verseKey: string;
  chapter: number;
  verse: number;
  pageNumber?: number;
  tokens: FrontierToken[];
}

/** One word of the Mushaf, drawn by the app from Quran Foundation by its location. */
export interface MushafWordRef {
  verseKey: string;
  location: string;
}

export interface FrontierTarget {
  nodeId: string;
  /** The first occurrence of the target in the Focus Track, shown as the Mushaf word. */
  example: MushafWordRef | null;
  layer: 1 | 2 | 3 | 4;
  nodeType: string;
  root: string | null;
  wazn: string | null;
  reason: 'queued_from_reader' | 'i_plus_1_unlock' | 'highest_frequency';
  unlocksAyahs: string[];
  corpusOccurrences: number;
}

export interface InductiveSession {
  target: FrontierTarget;
  terminologyMode: TerminologyMode;
  beats: {
    encounter: {
      ayahs: Array<{
        verseKey: string;
        chapter: number;
        verse: number;
        highlightLocations: string[];
      }>;
    };
    /**
     * Pick the meaning of the word at `location`. The right answer and the two distractors are
     * Quran Foundation's glosses for those words, which the app reads live; it drops the drill
     * when any two of them read the same.
     */
    drills: Array<{
      id: string;
      kind: 'meaning_in_context';
      verseKey: string;
      location: string;
      distractors: MushafWordRef[];
    }>;
    unlockAyah: {
      verseKey: string;
      chapter: number;
      verse: number;
    } | null;
    impact: {
      corpusOccurrences: number;
      unlockedAyahCount: number;
    };
  };
}

export function resolveFocusChapters(opts: {
  focusTrackType: FocusTrackType;
  focusChapter?: number | null;
  hifzChapter?: number | null;
  dailyPortionChapter?: number | null;
}): number[] {
  switch (opts.focusTrackType) {
    case 'prayer_surahs':
      return [...PRAYER_SURAH_CHAPTERS];
    case 'juz_amma':
      return [...JUZ_AMMA_CHAPTERS];
    case 'hifz_current':
      return opts.hifzChapter && opts.hifzChapter >= 1 && opts.hifzChapter <= 114
        ? [opts.hifzChapter]
        : [...PRAYER_SURAH_CHAPTERS];
    case 'daily_portion':
      return opts.dailyPortionChapter &&
        opts.dailyPortionChapter >= 1 &&
        opts.dailyPortionChapter <= 114
        ? [opts.dailyPortionChapter]
        : [...PRAYER_SURAH_CHAPTERS];
    case 'custom_surah':
      return opts.focusChapter && opts.focusChapter >= 1 && opts.focusChapter <= 114
        ? [opts.focusChapter]
        : [...PRAYER_SURAH_CHAPTERS];
  }
}

export interface NodeMeta {
  id: string;
  layer: 1 | 2 | 3 | 4;
  nodeType: string;
  arabicLabel: string;
  corpusOccurrences: number;
}

/**
 * Selects the single highest-leverage next node to teach inside the Focus Track:
 * 1. Any unknown lemma explicitly queued by the Learner from the Read tab.
 * 2. True i+1 node: the node that pushes the most Focus Track ayahs from >=75% base coverage to 100%.
 * 3. Highest-frequency unknown Layer 1 (clitic/particle) node for brand-new Learners.
 * 4. Highest-frequency unknown Layer 2 lemma in the Focus Track.
 */
export function selectNextFrontierTarget(opts: {
  ayahs: readonly FrontierAyah[];
  masteryByNode: ReadonlyMap<string, number>;
  nodeMeta: ReadonlyMap<string, NodeMeta>;
  queuedLemmas?: readonly string[];
  masteryThreshold?: number;
}): FrontierTarget | null {
  const threshold = opts.masteryThreshold ?? 0.65;

  const isKnown = (nodeId: string) => (opts.masteryByNode.get(nodeId) ?? 0) >= threshold;

  const tokenMeta = new Map<
    string,
    { root: string | null; wazn: string | null; example: MushafWordRef }
  >();
  const unknownCounts = new Map<string, number>();
  const unlocksByNode = new Map<string, Set<string>>();

  for (const ayah of opts.ayahs) {
    const unknownInAyah = new Set<string>();
    const tokenScores: number[] = [];

    // A word with no lemma (most attached pronouns) has nothing to teach yet, so it neither helps
    // nor hurts an ayah's coverage; the feed's coverage figure leaves it out the same way.
    const graded = ayah.tokens.filter((t) => t.coreNodeIds.length > 0);
    for (const tok of graded) {
      const scores = tok.coreNodeIds.map((nid) => opts.masteryByNode.get(nid) ?? 0);
      tokenScores.push(computeTokenMastery(scores));
      for (const nid of tok.coreNodeIds) {
        if (!tokenMeta.has(nid)) {
          tokenMeta.set(nid, {
            root: tok.root,
            wazn: tok.wazn,
            example: { verseKey: ayah.verseKey, location: tok.location },
          });
        }
        if (!isKnown(nid)) {
          unknownInAyah.add(nid);
          unknownCounts.set(nid, (unknownCounts.get(nid) ?? 0) + 1);
        }
      }
    }

    const baseCoverage = computeAyahCoverage(tokenScores);
    const knownTokenCount = tokenScores.filter((s) => s >= threshold).length;
    const isShortIPlus1 =
      graded.length >= 2 && graded.length <= 3 && knownTokenCount >= graded.length - 1;
    if (unknownInAyah.size === 1 && (baseCoverage >= 0.5 || isShortIPlus1)) {
      const onlyNode = [...unknownInAyah][0]!;
      let set = unlocksByNode.get(onlyNode);
      if (!set) {
        set = new Set();
        unlocksByNode.set(onlyNode, set);
      }
      set.add(ayah.verseKey);
    }
  }

  const buildTarget = (nodeId: string, reason: FrontierTarget['reason']): FrontierTarget => {
    const meta = opts.nodeMeta.get(nodeId);
    const tMeta = tokenMeta.get(nodeId);
    return {
      nodeId,
      example: tMeta?.example ?? null,
      layer: meta?.layer ?? (nodeId.startsWith('l1:') ? 1 : 2),
      nodeType: meta?.nodeType ?? (nodeId.startsWith('l1:') ? 'particle' : 'lemma'),
      root: tMeta?.root ?? null,
      wazn: tMeta?.wazn ?? null,
      reason,
      unlocksAyahs: [...(unlocksByNode.get(nodeId) ?? [])],
      corpusOccurrences: meta?.corpusOccurrences ?? 0,
    };
  };

  // Priority 1: Learner-queued word from Read tab
  for (const lem of opts.queuedLemmas ?? []) {
    const l2Id = `l2:lemma:${lem}`;
    if (!isKnown(l2Id) && unknownCounts.has(l2Id)) {
      return buildTarget(l2Id, 'queued_from_reader');
    }
  }

  // Priority 2: True i+1 unlock node
  if (unlocksByNode.size > 0) {
    const bestIPlus1 = [...unlocksByNode.entries()].sort((a, b) => {
      if (b[1].size !== a[1].size) return b[1].size - a[1].size;
      const occA = opts.nodeMeta.get(a[0])?.corpusOccurrences ?? 0;
      const occB = opts.nodeMeta.get(b[0])?.corpusOccurrences ?? 0;
      return occB - occA || a[0].localeCompare(b[0]);
    })[0]!;
    return buildTarget(bestIPlus1[0], 'i_plus_1_unlock');
  }

  if (unknownCounts.size === 0) return null;

  // Priority 3: Highest-frequency unknown node in Focus Track
  const allUnknowns = [...unknownCounts.entries()].sort((a, b) => {
    const occA = opts.nodeMeta.get(a[0])?.corpusOccurrences ?? a[1];
    const occB = opts.nodeMeta.get(b[0])?.corpusOccurrences ?? b[1];
    return occB - occA || a[0].localeCompare(b[0]);
  });
  return buildTarget(allUnknowns[0]![0], 'highest_frequency');
}

/** Deterministic shuffle, so one ayah always yields the same lesson. */
function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const j = (h >>> 0) % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * How a gloss is compared when telling answers apart: case, brackets and spacing ignored, so
 * "(of) the worlds" and "the worlds" count as the same answer.
 */
export function glossKey(gloss: string | null | undefined): string {
  return (gloss ?? '')
    .toLowerCase()
    .replace(/[()[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Two distractor words for a drill on `tok`: real words of the Focus Track with a different
 * lemma and a gloss unlike the right one and unlike each other. Words of the same ayah come
 * first, then the other encounter ayahs, then the rest of the Focus Track.
 */
function pickDistractors(
  tok: FrontierToken,
  tiers: ReadonlyArray<ReadonlyArray<{ verseKey: string; token: FrontierToken }>>,
): MushafWordRef[] {
  const seen = new Set([glossKey(tok.gloss)]);
  const out: MushafWordRef[] = [];
  for (const [i, tier] of tiers.entries()) {
    for (const c of shuffleWithSeed(tier, `${tok.location}:distractor:${i}`)) {
      if (out.length === 2) return out;
      const key = glossKey(c.token.gloss);
      if (!key || !c.token.lemma || c.token.lemma === tok.lemma || seen.has(key)) continue;
      seen.add(key);
      out.push({ verseKey: c.verseKey, location: c.token.location });
    }
  }
  return out.length === 2 ? out : [];
}

/** Builds an Inductive Session strictly from authentic Quranic ayahs in the Focus Track. */
export function buildInductiveSession(opts: {
  target: FrontierTarget;
  ayahs: readonly FrontierAyah[];
  /** More ayat to draw wrong answers from, after the lesson's own (the Fātiḥah journey). */
  distractorAyahs?: readonly FrontierAyah[];
  terminologyMode: TerminologyMode;
}): InductiveSession {
  const hasTarget = (t: FrontierToken) => t.coreNodeIds.includes(opts.target.nodeId);
  const matchingAyahs = opts.ayahs.filter((a) => a.tokens.some(hasTarget));
  const encounter = matchingAyahs.slice(0, 2);

  const encounterAyahs = encounter.map((a) => ({
    verseKey: a.verseKey,
    chapter: a.chapter,
    verse: a.verse,
    highlightLocations: a.tokens.filter(hasTarget).map((t) => t.location),
  }));

  const withKey = (list: readonly FrontierAyah[]) =>
    list.flatMap((a) => a.tokens.map((token) => ({ verseKey: a.verseKey, token })));

  const drills: InductiveSession['beats']['drills'] = [];
  for (const a of matchingAyahs.slice(0, 3)) {
    const tok = a.tokens.find(hasTarget);
    if (!tok || !glossKey(tok.gloss)) continue;
    const distractors = pickDistractors(tok, [
      withKey([a]),
      withKey(encounter.filter((e) => e !== a)),
      withKey(opts.ayahs),
      withKey(opts.distractorAyahs ?? []),
    ]);
    if (distractors.length !== 2) continue;
    drills.push({
      id: `drill:${tok.location}:meaning`,
      kind: 'meaning_in_context',
      verseKey: a.verseKey,
      location: tok.location,
      distractors,
    });
  }

  const unlockCandidate =
    matchingAyahs.find((a) => opts.target.unlocksAyahs.includes(a.verseKey)) ??
    matchingAyahs[0] ??
    null;

  return {
    target: opts.target,
    terminologyMode: opts.terminologyMode,
    beats: {
      encounter: { ayahs: encounterAyahs },
      drills,
      unlockAyah: unlockCandidate
        ? {
            verseKey: unlockCandidate.verseKey,
            chapter: unlockCandidate.chapter,
            verse: unlockCandidate.verse,
          }
        : null,
      impact: {
        corpusOccurrences: opts.target.corpusOccurrences,
        unlockedAyahCount: opts.target.unlocksAyahs.length,
      },
    },
  };
}

/** The Fātiḥah journey (ADR 0010): the Learn tab walks Al-Fātiḥah's seven ayat, in order. */
export const JOURNEY_CHAPTER = 1;
export const JOURNEY_AYAH_COUNT = 7;
export const JOURNEY_VERSE_KEYS: readonly string[] = Array.from(
  { length: JOURNEY_AYAH_COUNT },
  (_, i) => `${JOURNEY_CHAPTER}:${i + 1}`,
);

export type JourneyAyahState = 'done' | 'current' | 'later';

/**
 * Where a Learner stands on the journey: every ayah up to the first not done is reachable, the
 * first not done is `current`, the rest are `later`. Done rows out of order (never written by the
 * server, but tolerated) still count as done.
 */
export function journeyStates(done: ReadonlySet<string>): {
  ayahs: Array<{ verseKey: string; state: JourneyAyahState }>;
  current: string | null;
} {
  const current = JOURNEY_VERSE_KEYS.find((k) => !done.has(k)) ?? null;
  return {
    ayahs: JOURNEY_VERSE_KEYS.map((verseKey) => ({
      verseKey,
      state: done.has(verseKey) ? 'done' : verseKey === current ? 'current' : 'later',
    })),
    current,
  };
}

/**
 * Light up my prayer (ADR 0029): the short surahs the journey goes on to after Al-Fātiḥah. All of
 * them open together once Al-Fātiḥah is finished, because a Learner starts with the one they
 * recite; inside a surah the ayat go in order. `learner_ayah_journey` enforces the same rule.
 */
export const JOURNEY_SURAHS: readonly { chapter: number; ayahCount: number }[] = [
  { chapter: 112, ayahCount: 4 },
  { chapter: 113, ayahCount: 5 },
  { chapter: 114, ayahCount: 6 },
  { chapter: 108, ayahCount: 3 },
  { chapter: 103, ayahCount: 3 },
  { chapter: 110, ayahCount: 3 },
  { chapter: 109, ayahCount: 6 },
];

const keysOf = (chapter: number, ayahCount: number): string[] =>
  Array.from({ length: ayahCount }, (_, i) => `${chapter}:${i + 1}`);

const JOURNEY_KEYS: ReadonlySet<string> = new Set([
  ...JOURNEY_VERSE_KEYS,
  ...JOURNEY_SURAHS.flatMap((s) => keysOf(s.chapter, s.ayahCount)),
]);

/** Whether the journey has a lesson for this ayah at all, open or not. */
export const isJourneyAyah = (verseKey: string): boolean => JOURNEY_KEYS.has(verseKey);

export interface JourneySurah {
  chapter: number;
  /** False until Al-Fātiḥah is finished. */
  open: boolean;
  ayahs: Array<{ verseKey: string; state: JourneyAyahState }>;
  /** The ayah to learn next in this surah; null while it is closed and once it is finished. */
  current: string | null;
}

/** Where a Learner stands in each surah after Al-Fātiḥah. */
export function journeySurahs(done: ReadonlySet<string>): JourneySurah[] {
  const open = journeyStates(done).current === null;
  return JOURNEY_SURAHS.map(({ chapter, ayahCount }) => {
    const keys = keysOf(chapter, ayahCount);
    const current = open ? (keys.find((k) => !done.has(k)) ?? null) : null;
    return {
      chapter,
      open,
      ayahs: keys.map((verseKey) => ({
        verseKey,
        state: done.has(verseKey) ? 'done' : verseKey === current ? 'current' : 'later',
      })),
      current,
    };
  });
}

/** The ayah to learn next in the surah `verseKey` belongs to. */
export function currentBeside(done: ReadonlySet<string>, verseKey: string): string | null {
  const chapter = Number(verseKey.split(':')[0]);
  if (chapter === JOURNEY_CHAPTER) return journeyStates(done).current;
  return journeySurahs(done).find((s) => s.chapter === chapter)?.current ?? null;
}

/**
 * An Ayah Lesson on one given ayah. The word taught is the ayah's own most useful unknown lemma
 * (the usual frontier choice, limited to this ayah and to lemmas, because only a lemma goes to
 * Review); the read-back is always this ayah. Distractors come from this ayah first, then from
 * `distractorAyahs` (the rest of the surah). When every lemma of the ayah is already known there
 * is no word to check: the result is null and the lesson is the Malam's reading and the read-back
 * alone, which grades nothing.
 */
export function buildAyahSession(opts: {
  verseKey: string;
  ayah: FrontierAyah;
  distractorAyahs: readonly FrontierAyah[];
  masteryByNode: ReadonlyMap<string, number>;
  nodeMeta: ReadonlyMap<string, NodeMeta>;
  terminologyMode: TerminologyMode;
}): InductiveSession | null {
  const lemmaOnly: FrontierAyah = {
    ...opts.ayah,
    tokens: opts.ayah.tokens.map((t) => ({
      ...t,
      coreNodeIds: t.coreNodeIds.filter((n) => n.startsWith('l2:lemma:')),
    })),
  };
  const target = selectNextFrontierTarget({
    ayahs: [lemmaOnly],
    masteryByNode: opts.masteryByNode,
    nodeMeta: opts.nodeMeta,
  });
  if (!target) return null;
  const session = buildInductiveSession({
    target,
    ayahs: [lemmaOnly],
    distractorAyahs: opts.distractorAyahs.filter((a) => a.verseKey !== opts.verseKey),
    terminologyMode: opts.terminologyMode,
  });
  return {
    ...session,
    beats: {
      ...session.beats,
      unlockAyah: {
        verseKey: opts.ayah.verseKey,
        chapter: opts.ayah.chapter,
        verse: opts.ayah.verse,
      },
    },
  };
}
