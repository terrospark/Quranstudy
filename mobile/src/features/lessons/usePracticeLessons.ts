import { useActiveLearnerId } from '../../api/queries';
import {
  useQuranLessonProgress,
  useQuranLessons,
  useUnlockedAyahs,
  type QuranLesson,
  type QuranLessonStage,
  type SurahComprehension,
  type UnlockedAyah,
} from '../../api/quranLessons';
import { useVocabSummary } from '../../api/vocab';

export interface LessonRowView {
  lesson: QuranLesson;
  completed: boolean;
  isNext: boolean;
}

export interface PracticeLessonsView {
  loading: boolean;
  stages: QuranLessonStage[];
  stage: QuranLessonStage | null;
  rows: LessonRowView[];
  completedCount: number;
  totalCount: number;
  unlockedCoverage: number;
  nextLesson: QuranLesson | null;
  allComplete: boolean;
  dueCount: number;
  unlockedAyahs: UnlockedAyah[];
  surahComprehension: SurahComprehension[];
}

/** Shared view model for the top of Practice (RN + SwiftUI): active Stage lessons + unified FSRS due count. */
export function usePracticeLessons(selectedStage?: number | null): PracticeLessonsView {
  const learnerId = useActiveLearnerId();
  const curriculum = useQuranLessons();
  const progress = useQuranLessonProgress(learnerId);
  const vocab = useVocabSummary(learnerId);
  const unlocked = useUnlockedAyahs(learnerId);

  const allLessons = curriculum.data?.lessons ?? [];
  const stages = curriculum.data?.stages ?? [];
  const completed = new Set(progress.data?.completedIds ?? []);
  const nextLesson = allLessons.find((l) => !completed.has(l.id)) ?? allLessons[allLessons.length - 1] ?? null;
  const activeStageNum = selectedStage ?? nextLesson?.stage ?? 1;
  const stage = stages.find((s) => s.stage === activeStageNum) ?? stages[0] ?? null;
  const stageLessons = allLessons.filter((l) => l.stage === activeStageNum);
  const completedInStage = stageLessons.filter((l) => completed.has(l.id)).length;
  const rows: LessonRowView[] = stageLessons.map((lesson) => ({
    lesson,
    completed: completed.has(lesson.id),
    isNext: nextLesson?.id === lesson.id && !completed.has(lesson.id),
  }));
  const completedCoverages = allLessons
    .filter((l) => completed.has(l.id))
    .map((l) => l.coveragePercent ?? 0);
  const unlockedCoverage = completedCoverages.length > 0 ? Math.max(...completedCoverages) : 0;

  return {
    loading: !curriculum.data,
    stages,
    stage,
    rows,
    completedCount: completedInStage,
    totalCount: stageLessons.length,
    unlockedCoverage,
    nextLesson,
    allComplete: allLessons.length > 0 && allLessons.every((l) => completed.has(l.id)),
    dueCount: vocab.data?.due ?? 0,
    unlockedAyahs: unlocked.data?.unlockedAyahs ?? [],
    surahComprehension: unlocked.data?.surahComprehension ?? [],
  };
}
