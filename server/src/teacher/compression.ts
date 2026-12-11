/**
 * Repetition Compression for the unified FSRS Review queue (ADR 0002 & ADR 0008).
 *
 * When 3 or more due vocabulary/particle lemmas co-occur in a single authentic Quranic ayah
 * whose remaining tokens are already largely known (>= 80%), bundles those due cards into
 * one Ayah Comprehension Challenge—cutting flashcard fatigue while shifting review into real reading.
 */

export interface CompressibleDueItem {
  key: string;
  lemma: string | null;
  item_type: string;
  due_on: string;
}

export interface AyahCompressionCandidate {
  verseKey: string;
  chapter: number;
  verse: number;
  lemmas: string[];
}

export interface CompressedAyahChallenge {
  item_type: 'compressed_ayah';
  key: string; // e.g. 'ayah:1:5'
  verseKey: string;
  chapter: number;
  verse: number;
  due_on: string;
  memberKeys: string[];
}

export interface CompressionResult<T extends CompressibleDueItem> {
  compressed: CompressedAyahChallenge[];
  remaining: T[];
}

export function compressDueQueue<T extends CompressibleDueItem>(opts: {
  dueItems: readonly T[];
  ayahCandidates: readonly AyahCompressionCandidate[];
  knownLemmas: ReadonlySet<string>;
  minClusterSize?: number;
  minNonDueCoverage?: number;
}): CompressionResult<T> {
  const minCluster = opts.minClusterSize ?? 3;
  const minCoverage = opts.minNonDueCoverage ?? 0.8;

  const dueByLemma = new Map<string, T>();
  for (const item of opts.dueItems) {
    if (item.lemma && !dueByLemma.has(item.lemma)) {
      dueByLemma.set(item.lemma, item);
    }
  }

  if (dueByLemma.size < minCluster) {
    return { compressed: [], remaining: [...opts.dueItems] };
  }

  const consumedKeys = new Set<string>();
  const compressed: CompressedAyahChallenge[] = [];

  // Score each candidate ayah by how many unconsumed due lemmas it covers.
  const ranked = [...opts.ayahCandidates].sort(
    (a, b) => a.chapter - b.chapter || a.verse - b.verse,
  );

  while (true) {
    let best: {
      candidate: AyahCompressionCandidate;
      matchedItems: T[];
    } | null = null;

    for (const c of ranked) {
      const uniqueLemmas = [...new Set(c.lemmas)];
      const matchedItems: T[] = [];
      let nonDueCount = 0;
      let nonDueKnown = 0;

      for (const lem of uniqueLemmas) {
        const dueItem = dueByLemma.get(lem);
        if (dueItem && !consumedKeys.has(dueItem.key)) {
          matchedItems.push(dueItem);
        } else {
          nonDueCount += 1;
          if (opts.knownLemmas.has(lem)) nonDueKnown += 1;
        }
      }

      if (matchedItems.length < minCluster) continue;
      const nonDueCov = nonDueCount === 0 ? 1 : nonDueKnown / nonDueCount;
      if (nonDueCov < minCoverage) continue;

      if (!best || matchedItems.length > best.matchedItems.length) {
        best = { candidate: c, matchedItems };
      }
    }

    if (!best) break;

    const earliestDue = best.matchedItems.reduce(
      (min, item) => (item.due_on < min ? item.due_on : min),
      best.matchedItems[0]!.due_on,
    );
    const memberKeys = best.matchedItems.map((m) => m.key);
    for (const k of memberKeys) consumedKeys.add(k);

    compressed.push({
      item_type: 'compressed_ayah',
      key: `ayah:${best.candidate.verseKey}`,
      verseKey: best.candidate.verseKey,
      chapter: best.candidate.chapter,
      verse: best.candidate.verse,
      due_on: earliestDue,
      memberKeys,
    });
  }

  const remaining = opts.dueItems.filter((item) => !consumedKeys.has(item.key));
  return { compressed, remaining };
}

export interface CompressedGradeOutcome {
  passedKeys: string[];
  missedKeys: string[];
  followUpIsolatedKeys: string[];
}

/**
 * Grades a completed Compressed Ayah Challenge:
 * - Passed member lemmas receive 'good' + FIRe credit.
 * - Missed member lemmas receive 'again' and are queued for isolated follow-up drills.
 */
export function gradeCompressedChallenge(
  memberKeys: readonly string[],
  missedKeys: readonly string[],
): CompressedGradeOutcome {
  const missedSet = new Set(missedKeys);
  const passed: string[] = [];
  const missed: string[] = [];
  for (const key of memberKeys) {
    if (missedSet.has(key)) missed.push(key);
    else passed.push(key);
  }
  return {
    passedKeys: passed,
    missedKeys: missed,
    followUpIsolatedKeys: [...missed],
  };
}
