import { useDailyPortionHistory, useFamilyWeek } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useReadingStats } from '../../api/reading';
import type { DailyPortionState, DailyPortionUnit } from '../../api/types';
import { useIsGuest } from '../../state/auth';
import { useThemeSettings } from '../../theme/settings';
import { useFatihahJourney } from '../../api/teacher';
import { ayahOfKey, nextAyah } from '../fatihah/prayerSurahs';
import { BAND_LINKS, type StreakFacts } from './streakBand';

export const FIRST_LESSON_ID = 'stage1-lesson-1';

/** `week` is null until the week's history has loaded: unknown is never shown as zero. */
export type TodayStats = {
  streak: number;
  /** The Learner's best streak, and what the streak's band is drawn from. */
  longest: number;
  band: Omit<StreakFacts, 'current'>;
  ayatRead: number;
  week: number | null;
  unit: DailyPortionUnit;
};
/** The Learner's next ayah: Al-Fātiḥah (ADR 0010), then a prayer surah they have begun (ADR 0029). */
export type TodayLesson = { verseKey: string; n: number };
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
  // The streak's band is drawn day by day, so it needs the days themselves: asked for only where it shows.
  const bandLearner = guest || !showStats ? null : learnerId;
  const history = useDailyPortionHistory(bandLearner, BAND_LINKS);
  const due = useHifzDue(learnerId);
  // A guest has no journey; a signed-in Learner waits for theirs, so no one is shown the wrong ayah.
  const journey = useFatihahJourney(guest ? null : learnerId);

  const settings = state?.settings ?? null;
  const ayatRead = reading.data?.ayatRead ?? 0;
  const stats: TodayStats | null =
    !guest && showStats && state && settings && ayatRead > 0
      ? {
          streak: state.streak.current,
          longest: Math.max(state.streak.longest, state.streak.current),
          band: {
            graceUsedOn: state.streak.graceUsedOn,
            missed: (history.data ?? []).filter((d) => d.status !== 'done' && d.date < state.today.date).map((d) => d.date),
            today: state.today.date,
            completed: state.today.completed,
          },
          ayatRead,
          week: (learnerId ? week.data?.[learnerId] : undefined) ?? null,
          unit: settings.unit,
        }
      : null;

  const current = guest ? null : nextAyah(journey.data);
  const lesson: TodayLesson | null = current ? { verseKey: current, n: ayahOfKey(current) } : null;

  const refetch = async () => {
    // refetch ignores `enabled`, so never ask for a learner's data without one.
    if (!learnerId) return;
    await Promise.allSettled([reading.refetch(), week.refetch(), due.refetch(), ...(bandLearner ? [history.refetch()] : [])]);
  };

  return { stats, lesson, reviewDue: due.data?.length ?? 0, refetch };
}
