import type { GrammarProgress, GrammarTopic } from '../../api/grammar';
import { useGrammarCatalog, useGrammarProgress } from '../../api/grammar';
import { useActiveLearnerId } from '../../api/queries';
import { topicRows, type TopicRow } from './topics';

export type TopicRows = ReturnType<typeof topicRows>;

const NO_PROGRESS: GrammarProgress = { topics: {}, items: {} };

export type GrammarHomeView =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; rows: TopicRows };

/** Loads catalog + learner progress and derives Beginner/Intermediate rows + Mixed flag once. */
export function useGrammarHome(): GrammarHomeView {
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const progress = useGrammarProgress(learnerId);

  const error = catalog.error ?? (learnerId ? progress.error : null);
  if (error) {
    return {
      status: 'error',
      retry: () => {
        void catalog.refetch();
        if (learnerId) void progress.refetch();
      },
    };
  }
  if (!catalog.data || (learnerId && !progress.data)) {
    return { status: 'loading' };
  }
  return {
    status: 'ready',
    rows: topicRows(catalog.data, progress.data ?? NO_PROGRESS),
  };
}

export type GrammarTopicView =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'missing' }
  | { status: 'ready'; topic: GrammarTopic; row: TopicRow | undefined };

/** Loads one Grammar Topic and its mastery row for both RN and SwiftUI topic screens. */
export function useGrammarTopic(topicId: string): GrammarTopicView {
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const progress = useGrammarProgress(learnerId);
  const topic = catalog.data?.topics.find((t) => t.id === topicId);

  if (topic) {
    const row =
      catalog.data && progress.data
        ? (() => {
            const rows = topicRows(catalog.data, progress.data);
            return [...rows.beginner, ...rows.intermediate].find((r) => r.topic.id === topicId);
          })()
        : undefined;
    return { status: 'ready', topic, row };
  }
  if (catalog.error) {
    return {
      status: 'error',
      retry: () => {
        void catalog.refetch();
      },
    };
  }
  if (catalog.data) {
    return { status: 'missing' };
  }
  return { status: 'loading' };
}
