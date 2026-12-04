/**
 * QHVLE Phase 4 — contextual ayah selection (spec §7 :348-368).
 *
 * Pure logic: it ranks VERIFIED ayah occurrences (injected from quran_words) and never
 * creates Quranic text. Output references real verse locations only; the client hydrates
 * the text from the existing verified Mushaf data. "Exposure is not recall" (:354-356)
 * is enforced upstream by the exposure endpoint — this module only chooses practice.
 */

export interface VerifiedAyahOccurrence {
  /** Verse location 'c:v' from quran_words. */
  verseKey: string;
  /** Lemma encountered in that ayah (canonical, from the verified occurrence table). */
  lemma: string;
  /** Word position, for a stable, human-ordered example. */
  position: number;
}

export interface ContextualPractice {
  verseKey: string;
  lemmas: string[];
  reason: 'due' | 'recent' | 'several_studied' | 'high_frequency';
}

export interface ContextualSelectionOptions {
  dueLemmas: ReadonlySet<string>;
  recentLemmas: ReadonlySet<string>;
  studiedLemmas: ReadonlySet<string>;
  /** Lower rank = more frequent; injected from the derived frequency view. */
  frequencyRank: (lemma: string) => number;
  limit: number;
  /** Learner's current 'c:v' position — a soft tie-break toward what they are reading (§7). */
  nearVerseKey?: string | null;
}

type Grouped = { verseKey: string; lemmas: Set<string>; count: number };

function groupByAyah(occurrences: readonly VerifiedAyahOccurrence[]): Grouped[] {
  const map = new Map<string, Grouped>();
  for (const o of occurrences) {
    let g = map.get(o.verseKey);
    if (!g) {
      g = { verseKey: o.verseKey, lemmas: new Set(), count: 0 };
      map.set(o.verseKey, g);
    }
    g.lemmas.add(o.lemma);
    g.count += 1;
  }
  return [...map.values()];
}

const byKey = (a: Grouped, b: Grouped): number =>
  a.verseKey.localeCompare(b.verseKey, 'en', { numeric: true });

function chapterOf(key: string): number {
  return Number(key.split(':')[0] ?? 0);
}

/**
 * Select ayahs for contextual practice using the spec's priority order (:362-368):
 *   1. ayahs containing words due for contextual reinforcement
 *   2. ayahs containing recently learned words
 *   3. ayahs containing several previously studied words
 *   4. other ayahs containing high-frequency vocabulary
 * Within a tier, more matched lemmas win, then verse order, so output is deterministic.
 */
export function selectContextualAyahs(
  occurrences: readonly VerifiedAyahOccurrence[],
  opts: ContextualSelectionOptions,
): ContextualPractice[] {
  const groups = groupByAyah(occurrences);
  const chosen: ContextualPractice[] = [];
  const used = new Set<string>();

  const matches = (g: Grouped, set: ReadonlySet<string>): number =>
    [...g.lemmas].filter((l) => set.has(l)).length;
  const add = (g: Grouped, reason: ContextualPractice['reason']) => {
    if (chosen.length >= opts.limit || used.has(g.verseKey)) return;
    used.add(g.verseKey);
    chosen.push({ verseKey: g.verseKey, lemmas: [...g.lemmas].sort(), reason });
  };

  // Within a tier, rank by the number of MATCHING lemmas (not total occurrence rows),
  // then proximity to the learner's current reading position, then verse order —
  // deterministic and faithful to the documented rule (:59) and §7's "actual Mushaf".
  const proximity = (a: Grouped, b: Grouped): number => {
    if (!opts.nearVerseKey) return 0;
    const near = chapterOf(opts.nearVerseKey);
    return Math.abs(chapterOf(a.verseKey) - near) - Math.abs(chapterOf(b.verseKey) - near);
  };
  const byMatches =
    (set: ReadonlySet<string>) =>
    (a: Grouped, b: Grouped): number =>
      matches(b, set) - matches(a, set) || proximity(a, b) || byKey(a, b);

  // Tier 1 — due for contextual reinforcement.
  groups
    .filter((g) => matches(g, opts.dueLemmas) > 0)
    .sort(byMatches(opts.dueLemmas))
    .forEach((g) => add(g, 'due'));

  // Tier 2 — recently learned.
  groups
    .filter((g) => matches(g, opts.recentLemmas) > 0)
    .sort(byMatches(opts.recentLemmas))
    .forEach((g) => add(g, 'recent'));

  // Tier 3 — several studied words in one ayah (spec "several previously studied").
  groups
    .filter((g) => matches(g, opts.studiedLemmas) >= 2)
    .sort(byMatches(opts.studiedLemmas))
    .forEach((g) => add(g, 'several_studied'));

  // Tier 4 — high-frequency vocabulary, ranked from the derived verified frequency.
  groups
    .filter((g) => [...g.lemmas].some((l) => Number.isFinite(opts.frequencyRank(l))))
    .sort((a, b) => {
      const best = (g: Grouped) => Math.min(...[...g.lemmas].map((l) => opts.frequencyRank(l)));
      return best(a) - best(b) || proximity(a, b) || byKey(a, b);
    })
    .forEach((g) => add(g, 'high_frequency'));

  return chosen;
}
