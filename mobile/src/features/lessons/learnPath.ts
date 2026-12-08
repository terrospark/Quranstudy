import type { QuranLessonCurriculum } from '../../api/quranLessons';

export interface LearnLesson {
  id: string;
  order: number;
  title: string;
  arabicTitle: string | null;
  minutes: number | null;
  /** Share of the Quran's words this lesson brings a learner to (0–100), once it is done. */
  coverage: number | null;
  completed: boolean;
  isNext: boolean;
}

export interface LearnStage {
  stage: number;
  title: string;
  coverageLabel: string | null;
  done: number;
  total: number;
  lessons: LearnLesson[];
}

export interface LearnPath {
  stageCount: number;
  lessonCount: number;
  nextLessonId: string | null;
  stages: LearnStage[];
}

const text = (value: string | undefined | null): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/**
 * The whole course as the Learn tab draws it: every stage that has lessons, in order, with the
 * one lesson to do next marked. Anything the curriculum leaves out is null, never a placeholder.
 */
export function learnPath(curriculum: QuranLessonCurriculum, completed: ReadonlySet<string>): LearnPath {
  const ordered = [...curriculum.lessons].sort((a, b) => a.stage - b.stage || a.order - b.order);
  const nextLessonId = ordered.find((l) => !completed.has(l.id))?.id ?? null;
  const stageNumbers = [...new Set(ordered.map((l) => l.stage))];

  const stages: LearnStage[] = stageNumbers.map((n) => {
    const info = curriculum.stages.find((s) => s.stage === n);
    const lessons: LearnLesson[] = ordered
      .filter((l) => l.stage === n)
      .map((l) => ({
        id: l.id,
        order: l.order,
        title: l.title,
        arabicTitle: text(l.arabicTitle),
        minutes: typeof l.estimatedMinutes === 'number' && l.estimatedMinutes > 0 ? l.estimatedMinutes : null,
        coverage:
          typeof l.coveragePercent === 'number' && l.coveragePercent > 0 && l.coveragePercent <= 100
            ? l.coveragePercent
            : null,
        completed: completed.has(l.id),
        isNext: l.id === nextLessonId,
      }));
    return {
      stage: n,
      title: info?.title ?? '',
      coverageLabel: text(info?.coverageLabel),
      done: lessons.filter((l) => l.completed).length,
      total: lessons.length,
      lessons,
    };
  });

  return { stageCount: stages.length, lessonCount: ordered.length, nextLessonId, stages };
}

/** The same path with nothing marked as next: used while a learner's progress is not known. */
export function withoutNext(path: LearnPath): LearnPath {
  return {
    ...path,
    nextLessonId: null,
    stages: path.stages.map((s) => ({ ...s, lessons: s.lessons.map((l) => ({ ...l, isNext: false })) })),
  };
}
