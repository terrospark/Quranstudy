import type { QuranLesson, QuranLessonCurriculum, QuranLessonStage } from '../../../api/quranLessons';
import { learnPath } from '../learnPath';

function lesson(id: string, stage: number, order: number, extra: Partial<QuranLesson> = {}): QuranLesson {
  return {
    id,
    stage,
    order,
    title: `Title ${id}`,
    arabicTitle: 'بِسْمِ',
    subtitle: '',
    estimatedMinutes: 4,
    teach: [],
    practice: [],
    apply: { chapter: 1, verse: 1, verseKey: '1:1', caption: '', translation: '', words: [] },
    ...extra,
  };
}

function stage(n: number, extra: Partial<QuranLessonStage> = {}): QuranLessonStage {
  return { stage: n, title: `Stage title ${n}`, coverageLabel: `~${n}0%`, description: '', ...extra };
}

function curriculum(stages: QuranLessonStage[], lessons: QuranLesson[]): QuranLessonCurriculum {
  return { version: 1, stages, lessons };
}

describe('learnPath', () => {
  it('orders stages by number and lessons by order', () => {
    const path = learnPath(
      curriculum([stage(2), stage(1)], [lesson('c', 2, 1), lesson('b', 1, 2), lesson('a', 1, 1)]),
      new Set(),
    );
    expect(path.stages.map((s) => s.stage)).toEqual([1, 2]);
    expect(path.stages[0]!.lessons.map((l) => l.id)).toEqual(['a', 'b']);
    expect(path.stages[1]!.lessons.map((l) => l.id)).toEqual(['c']);
  });

  it('drops a stage that has no lessons and counts what is left', () => {
    const path = learnPath(curriculum([stage(1), stage(2), stage(3)], [lesson('a', 1, 1), lesson('c', 3, 1)]), new Set());
    expect(path.stages.map((s) => s.stage)).toEqual([1, 3]);
    expect(path.stageCount).toBe(2);
    expect(path.lessonCount).toBe(2);
  });

  it('marks only the first uncompleted lesson across all stages as next', () => {
    const path = learnPath(
      curriculum([stage(1), stage(2)], [lesson('a', 1, 1), lesson('b', 1, 2), lesson('c', 2, 1)]),
      new Set(['a', 'b']),
    );
    expect(path.nextLessonId).toBe('c');
    const all = path.stages.flatMap((s) => s.lessons);
    expect(all.filter((l) => l.isNext).map((l) => l.id)).toEqual(['c']);
    expect(all.filter((l) => l.completed).map((l) => l.id)).toEqual(['a', 'b']);
    expect(path.stages[0]).toMatchObject({ done: 2, total: 2 });
    expect(path.stages[1]).toMatchObject({ done: 0, total: 1 });
  });

  it('has no next lesson when every lesson is complete', () => {
    const path = learnPath(curriculum([stage(1)], [lesson('a', 1, 1)]), new Set(['a']));
    expect(path.nextLessonId).toBeNull();
    expect(path.stages[0]!.lessons[0]!.isNext).toBe(false);
  });

  it('turns missing details into null rather than a placeholder', () => {
    const path = learnPath(
      curriculum(
        [stage(1, { coverageLabel: '  ' })],
        [lesson('a', 1, 1, { arabicTitle: '', estimatedMinutes: undefined as unknown as number })],
      ),
      new Set(),
    );
    expect(path.stages[0]!.coverageLabel).toBeNull();
    expect(path.stages[0]!.lessons[0]).toMatchObject({ arabicTitle: null, minutes: null });
  });

  it('treats zero or negative minutes as unknown', () => {
    const path = learnPath(curriculum([stage(1)], [lesson('a', 1, 1, { estimatedMinutes: 0 })]), new Set());
    expect(path.stages[0]!.lessons[0]!.minutes).toBeNull();
  });

  it('keeps lessons whose stage has no stage entry, under an untitled stage', () => {
    const path = learnPath(curriculum([stage(1)], [lesson('a', 1, 1), lesson('z', 9, 1)]), new Set());
    expect(path.stages.map((s) => s.stage)).toEqual([1, 9]);
    expect(path.stages[1]).toMatchObject({ title: '', coverageLabel: null, total: 1 });
    expect(path.lessonCount).toBe(2);
  });

  it('is empty for an empty curriculum', () => {
    expect(learnPath(curriculum([], []), new Set())).toEqual({
      stageCount: 0,
      lessonCount: 0,
      nextLessonId: null,
      stages: [],
    });
  });
});
