import type { GrammarCatalog, GrammarProgress, GrammarSource, GrammarTopic } from '../../api/grammar';

// Pure logic for the Grammar topic list: how far along each topic is, and which one to do next.

export interface TopicRow {
  topic: GrammarTopic;
  /** Items in the catalog for this topic. */
  total: number;
  mastered: number;
  learning: number;
  /** The learner has tried at least one item of this topic. */
  started: boolean;
  /** Every item is mastered (a topic with no items is never complete). */
  complete: boolean;
  /** The first topic, in list order, that is not complete. At most one row is next. */
  isNext: boolean;
}

/**
 * Rows per level in catalog order. Counts come from joining the learner's item progress with the
 * catalog, so `mastered` always agrees with `total`; progress for items the catalog does not know
 * (or whose topic is unknown) is ignored.
 */
export function topicRows(
  catalog: GrammarCatalog,
  progress: GrammarProgress,
): { beginner: TopicRow[]; intermediate: TopicRow[] } {
  const counts = new Map<string, { total: number; mastered: number; learning: number }>();
  for (const t of catalog.topics) counts.set(t.id, { total: 0, mastered: 0, learning: 0 });
  for (const item of catalog.items) {
    const c = counts.get(item.topic);
    if (!c) continue;
    c.total += 1;
    const state = progress.items[item.id]?.state;
    if (state === 'mastered') c.mastered += 1;
    else if (state === 'learning') c.learning += 1;
  }

  const out = { beginner: [] as TopicRow[], intermediate: [] as TopicRow[] };
  let nextTaken = false;
  for (const topic of catalog.topics) {
    const { total, mastered, learning } = counts.get(topic.id)!;
    const complete = total > 0 && mastered === total;
    const isNext = !complete && !nextTaken;
    if (isNext) nextTaken = true;
    out[topic.level].push({ topic, total, mastered, learning, started: mastered + learning > 0, complete, isNext });
  }
  return out;
}

/** "Al-Fatiha 1:5" for a Quran sentence ("Surah 1:5" without a name); null for an invented one. */
export function sourceCaption(source: GrammarSource, chapterName?: string): string | null {
  if (source.kind !== 'quran') return null;
  return `${chapterName || 'Surah'} ${source.chapter}:${source.verse}`;
}
