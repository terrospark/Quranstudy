import { useMemo } from 'react';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useQuranLessonProgress, useQuranLessons } from '../../api/quranLessons';
import { useVocabSummary } from '../../api/vocab';
import { learnPath, withoutNext, type LearnPath } from './learnPath';

export interface LearnPathView {
  status: 'loading' | 'error' | 'ready';
  path: LearnPath | null;
  /** False when the learner's progress could not be loaded: the course shows, with nothing said about progress. */
  progressKnown: boolean;
  dueCount: number;
  retry: () => void;
}

/** The Learn tab's view (RN + SwiftUI): the whole lesson path and how many reviews are due. */
export function useLearnPath(): LearnPathView {
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const curriculum = useQuranLessons();
  const progress = useQuranLessonProgress(learnerId);
  const vocab = useVocabSummary(learnerId);

  const data = curriculum.data;
  const empty = !!data && data.lessons.length === 0;
  const completedIds = progress.data?.completedIds;
  // Until the account has loaded, "no learner" is not yet known to mean "guest".
  const whoKnown = !me.isLoading;
  // A guest has no progress to wait for. A learner whose progress failed still sees the course,
  // with no lesson singled out and no counts, because either would be a guess.
  const progressLoaded = !learnerId || completedIds !== undefined;
  const progressFailed = !progressLoaded && progress.isError;

  const path = useMemo(() => {
    if (!data || empty || !whoKnown || (!progressLoaded && !progressFailed)) return null;
    const built = learnPath(data, new Set(completedIds ?? []));
    return progressFailed ? withoutNext(built) : built;
  }, [data, empty, whoKnown, completedIds, progressLoaded, progressFailed]);

  // A course with no lessons is a failed load as far as the learner is concerned: say so and offer retry.
  const status: LearnPathView['status'] = path ? 'ready' : empty || (!data && curriculum.isError) ? 'error' : 'loading';

  return {
    status,
    path,
    progressKnown: !progressFailed,
    dueCount: vocab.data?.due ?? 0,
    retry: () => {
      if (!data || empty) void curriculum.refetch();
      if (progressFailed) void progress.refetch();
    },
  };
}
