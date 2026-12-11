/**
 * Live Ayah-Driven i+1 Curriculum Engine (ADR 0008).
 *
 * Selects the highest-leverage next Quranic node for a Learner's active Focus Track
 * (default: Prayer Surahs -> Juzu' 'Amma, or Learner's Hifz/Daily Portion/Custom Surah)
 * and builds an authentic 4-Beat Inductive Session with zero invented counts.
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
  arabic: string;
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

export interface FrontierTarget {
  nodeId: string;
  arabicLabel: string;
  layer: 1 | 2 | 3 | 4;
  nodeType: string;
  gloss: string | null;
  root: string | null;
  wazn: string | null;
  reason: 'queued_from_reader' | 'i_plus_1_unlock' | 'layer1_foundation' | 'highest_frequency';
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
    drills: Array<{
      id: string;
      kind: 'meaning_in_context' | 'clitic_slice' | 'root_identify';
      verseKey: string;
      location: string;
      arabic: string;
      options: string[];
      answer: number;
    }>;
    unlockAyah: {
      verseKey: string;
      chapter: number;
      verse: number;
      knownBeforePercent: number;
      knownAfterPercent: number;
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
    { gloss: string | null; root: string | null; wazn: string | null }
  >();
  const unknownCounts = new Map<string, number>();
  const unlocksByNode = new Map<string, Set<string>>();

  for (const ayah of opts.ayahs) {
    const unknownInAyah = new Set<string>();
    const tokenScores: number[] = [];

    for (const tok of ayah.tokens) {
      const scores = tok.coreNodeIds.map((nid) => opts.masteryByNode.get(nid) ?? 0);
      tokenScores.push(computeTokenMastery(scores));
      for (const nid of tok.coreNodeIds) {
        if (!tokenMeta.has(nid)) {
          tokenMeta.set(nid, { gloss: tok.gloss, root: tok.root, wazn: tok.wazn });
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
      ayah.tokens.length >= 2 &&
      ayah.tokens.length <= 3 &&
      knownTokenCount >= ayah.tokens.length - 1;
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
      arabicLabel: meta?.arabicLabel ?? nodeId.split(':').slice(2).join(':'),
      layer: meta?.layer ?? (nodeId.startsWith('l1:') ? 1 : 2),
      nodeType: meta?.nodeType ?? (nodeId.startsWith('l1:') ? 'particle' : 'lemma'),
      gloss: tMeta?.gloss ?? null,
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
    const l1Id = `l1:particle:${lem}`;
    if (!isKnown(l2Id) && (unknownCounts.has(l2Id) || opts.nodeMeta.has(l2Id))) {
      return buildTarget(l2Id, 'queued_from_reader');
    }
    if (!isKnown(l1Id) && (unknownCounts.has(l1Id) || opts.nodeMeta.has(l1Id))) {
      return buildTarget(l1Id, 'queued_from_reader');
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

  // Priority 3: Highest-frequency unknown Layer 1 node
  const layer1Unknowns = [...unknownCounts.entries()].filter(([id]) => {
    const m = opts.nodeMeta.get(id);
    return (m?.layer ?? (id.startsWith('l1:') ? 1 : 2)) === 1;
  });
  if (layer1Unknowns.length > 0) {
    layer1Unknowns.sort((a, b) => {
      const occA = opts.nodeMeta.get(a[0])?.corpusOccurrences ?? a[1];
      const occB = opts.nodeMeta.get(b[0])?.corpusOccurrences ?? b[1];
      return occB - occA || a[0].localeCompare(b[0]);
    });
    return buildTarget(layer1Unknowns[0]![0], 'layer1_foundation');
  }

  // Priority 4: Highest-frequency unknown node in Focus Track
  const allUnknowns = [...unknownCounts.entries()].sort((a, b) => {
    const occA = opts.nodeMeta.get(a[0])?.corpusOccurrences ?? a[1];
    const occB = opts.nodeMeta.get(b[0])?.corpusOccurrences ?? b[1];
    return occB - occA || a[0].localeCompare(b[0]);
  });
  return buildTarget(allUnknowns[0]![0], 'highest_frequency');
}

/** Deterministic option shuffle so correct answers are never stuck at index 0. */
function shuffleWithSeed(items: readonly string[], seed: string): string[] {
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

/** Builds a 4-Beat Inductive Session strictly from authentic Quranic ayahs in the Focus Track. */
export function buildInductiveSession(opts: {
  target: FrontierTarget;
  ayahs: readonly FrontierAyah[];
  masteryByNode: ReadonlyMap<string, number>;
  terminologyMode: TerminologyMode;
}): InductiveSession {
  const matchingAyahs = opts.ayahs.filter((a) =>
    a.tokens.some((t) => t.coreNodeIds.includes(opts.target.nodeId)),
  );

  const encounterAyahs = matchingAyahs.slice(0, 2).map((a) => ({
    verseKey: a.verseKey,
    chapter: a.chapter,
    verse: a.verse,
    highlightLocations: a.tokens
      .filter((t) => t.coreNodeIds.includes(opts.target.nodeId))
      .map((t) => t.location),
  }));

  // Collect real glosses from Focus Track tokens as authentic distractors (never invented).
  const distractorGlosses = [
    ...new Set(
      opts.ayahs
        .flatMap((a) => a.tokens)
        .map((t) => t.gloss?.trim())
        .filter((g): g is string => Boolean(g) && g !== opts.target.gloss),
    ),
  ];

  const drills: InductiveSession['beats']['drills'] = [];
  for (const a of matchingAyahs.slice(0, 3)) {
    const tok = a.tokens.find((t) => t.coreNodeIds.includes(opts.target.nodeId));
    if (!tok) continue;
    const rightGloss = tok.gloss ?? opts.target.gloss;
    if (rightGloss && distractorGlosses.length >= 2) {
      const options = shuffleWithSeed(
        [rightGloss, distractorGlosses[0]!, distractorGlosses[1]!],
        `${tok.location}:meaning`,
      );
      drills.push({
        id: `drill:${tok.location}:meaning`,
        kind: 'meaning_in_context',
        verseKey: a.verseKey,
        location: tok.location,
        arabic: tok.arabic,
        options,
        answer: options.indexOf(rightGloss),
      });
    }
  }

  const unlockCandidate =
    matchingAyahs.find((a) => opts.target.unlocksAyahs.includes(a.verseKey)) ??
    matchingAyahs[0] ??
    null;

  let unlockAyah: InductiveSession['beats']['unlockAyah'] = null;
  if (unlockCandidate) {
    const beforeScores = unlockCandidate.tokens.map((t) =>
      computeTokenMastery(t.coreNodeIds.map((nid) => opts.masteryByNode.get(nid) ?? 0)),
    );
    const afterScores = unlockCandidate.tokens.map((t) =>
      computeTokenMastery(
        t.coreNodeIds.map((nid) =>
          nid === opts.target.nodeId ? 0.85 : (opts.masteryByNode.get(nid) ?? 0),
        ),
      ),
    );
    unlockAyah = {
      verseKey: unlockCandidate.verseKey,
      chapter: unlockCandidate.chapter,
      verse: unlockCandidate.verse,
      knownBeforePercent: Math.round(computeAyahCoverage(beforeScores) * 100),
      knownAfterPercent: Math.round(computeAyahCoverage(afterScores) * 100),
    };
  }

  return {
    target: opts.target,
    terminologyMode: opts.terminologyMode,
    beats: {
      encounter: { ayahs: encounterAyahs },
      drills,
      unlockAyah,
      impact: {
        corpusOccurrences: opts.target.corpusOccurrences,
        unlockedAyahCount: opts.target.unlocksAyahs.length,
      },
    },
  };
}
