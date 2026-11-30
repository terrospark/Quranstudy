import { useFamilyWeek } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useQuranLessonProgress } from '../../api/quranLessons';
import { useReadingStats } from '../../api/reading';
import type { DailyPortionState, DailyPortionUnit } from '../../api/types';
import { useIsGuest } from '../../state/auth';
import { useThemeSettings } from '../../theme/settings';
import { usePracticeLessons } from '../lessons/usePracticeLessons';

export const FIRST_LESSON_ID = 'stage1-lesson-1';

/** `week` is null until the week's history has loaded: unknown is never shown as zero. */
export type TodayStats = { streak: number; ayatRead: number; week: number | null; unit: DailyPortionUnit };
export type TodayLesson = { id: string; title: string; minutes: number; first: boolean };
export type TodayCards = {
  stats: TodayStats | null;
  lesson: TodayLesson | null;
  reviewDue: number;
  /** Pull to refresh: reading totals, the week and reviews due. Never rejects. */
  refetch: () => Promise<void>;
};

/** What Today shows under the portion: progress tiles, the next lesson and reviews due. Nothing is shown as zero. */
export function useTodayCards(learnerId: string | null, state: DailyPortionState | undefined): TodayCards {
  const guest = useIsGuest();
  const showStats = useThemeSettings((s) => s.showStats);
  const reading = useReadingStats(learnerId);
  const week = useFamilyWeek(learnerId ? [learnerId] : []);
  const due = useHifzDue(learnerId);
  const lessons = usePracticeLessons();
  // The same query usePracticeLessons reads; asked for here to know whether it has answered.
  const progress = useQuranLessonProgress(learnerId);

  const settings = state?.settings ?? null;
  const ayatRead = reading.data?.ayatRead ?? 0;
  const stats: TodayStats | null =
    !guest && showStats && state && settings && ayatRead > 0
      ? {
          streak: state.streak.current,
          ayatRead,
          week: (learnerId ? week.data?.[learnerId] : undefined) ?? null,
          unit: settings.unit,
        }
      : null;

  // Without their progress every learner looks like a beginner, so a signed-in learner waits for it. A guest has none.
  const progressKnown = guest || !!progress.data;
  const next = lessons.loading || !progressKnown || lessons.allComplete ? null : lessons.nextLesson;
  const lesson: TodayLesson | null = next
    ? { id: next.id, title: next.title, minutes: next.estimatedMinutes, first: next.id === FIRST_LESSON_ID }
    : null;

  const refetch = async () => {
    // refetch ignores `enabled`, so never ask for a learner's data without one.
    if (!learnerId) return;
    await Promise.allSettled([reading.refetch(), week.refetch(), due.refetch()]);
  };

  return { stats, lesson, reviewDue: due.data?.length ?? 0, refetch };
}
