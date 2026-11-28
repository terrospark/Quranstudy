import { useMemo } from 'react';
import { useActiveLearnerId } from '../../api/queries';
import { useQuranLessonProgress, useQuranLessons } from '../../api/quranLessons';
import { useVocabSummary } from '../../api/vocab';
import { learnPath, withoutNext, type LearnPath } from './learnPath';

export interface LearnPathView {
  status: 'loading' | 'error' | 'ready';
  path: LearnPath | null;
  dueCount: number;
  retry: () => void;
}

/** The Learn tab's view (RN + SwiftUI): the whole lesson path and how many reviews are due. */
export function useLearnPath(): LearnPathView {
  const learnerId = useActiveLearnerId();
  const curriculum = useQuranLessons();
  const progress = useQuranLessonProgress(learnerId);
  const vocab = useVocabSummary(learnerId);

  const data = curriculum.data;
  const completedIds = progress.data?.completedIds;
  // A guest has no progress to wait for. A learner whose progress failed still sees the course,
  // just with no lesson singled out, because "next" would be a guess.
  const progressKnown = !learnerId || completedIds !== undefined;
  const progressFailed = !progressKnown && progress.isError;

  const path = useMemo(() => {
    if (!data || (!progressKnown && !progressFailed)) return null;
    const built = learnPath(data, new Set(completedIds ?? []));
    return progressFailed ? withoutNext(built) : built;
  }, [data, completedIds, progressKnown, progressFailed]);

  const status: LearnPathView['status'] = path ? 'ready' : !data && curriculum.isError ? 'error' : 'loading';

  return {
    status,
    path,
    dueCount: vocab.data?.due ?? 0,
    retry: () => {
      if (!data) void curriculum.refetch();
      if (progressFailed) void progress.refetch();
    },
  };
}
