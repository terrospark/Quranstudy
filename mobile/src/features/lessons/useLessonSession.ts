import { useState } from 'react';
import { useActiveLearnerId } from '../../api/queries';
import {
  useCompleteQuranLesson,
  useQuranLessons,
  type ApplyStep,
  type LessonImpact,
  type LessonPracticeItem,
  type QuranLesson,
  type TeachItem,
} from '../../api/quranLessons';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { isolateArabic } from '../grammar/MixedText';
import type { DrillOptionView, FeedbackTone, OptionMark } from '../grammar/useGrammarDrill';

const REVEAL_AFTER = 2;

export type LessonView =
  | { phase: 'loading' }
  | { phase: 'error'; retry: () => void }
  | { phase: 'notfound' }
  | {
      phase: 'teach';
      lesson: QuranLesson;
      index: number;
      total: number;
      item: TeachItem;
      canPrev: boolean;
      prev: () => void;
      next: () => void;
    }
  | {
      phase: 'practice';
      lesson: QuranLesson;
      index: number;
      total: number;
      item: LessonPracticeItem;
      prompt: string;
      options: DrillOptionView[];
      feedback: {
        tone: FeedbackTone;
        status: string;
        showExplanation: boolean;
        body: string;
      };
      canRetry: boolean;
      canAdvance: boolean;
      pick: (option: number) => void;
      retry: () => void;
      next: () => void;
    }
  | {
      phase: 'apply';
      lesson: QuranLesson;
      apply: ApplyStep;
      selectedWordIndex: number | null;
      selectWord: (index: number) => void;
      completing: boolean;
      completeError: string | null;
      complete: () => void;
    }
  | {
      phase: 'done';
      lesson: QuranLesson;
      /** Where the lesson sits in its stage; null when the stage has no name. */
      place: { n: number; total: number; stage: string } | null;
      /** Places in the Quran these words reach; null when no real count exists. */
      occurrences: number | null;
      /** How many items the server enrolled for review; null when it enrolled none or nothing was saved. */
  itemsAdded: number | null;
      finish: () => void;
    };

/**
 * How many places in the Quran the lesson's words reach, from real counts only: the server's figure
 * when it sends one, else the counts the lesson itself carries (once per root). Null when there is none.
 */
function realOccurrences(lesson: QuranLesson, impact: LessonImpact | null): number | null {
  if (impact && impact.corpusOccurrences > 0) return impact.corpusOccurrences;
  const seen = new Set<string>();
  let sum = 0;
  for (const t of lesson.teach) {
    if (!t.rootOccurrences || t.rootOccurrences <= 0) continue;
    if (t.root) {
      if (seen.has(t.root)) continue;
      seen.add(t.root);
    }
    sum += t.rootOccurrences;
  }
  return sum > 0 ? sum : null;
}

export function useLessonSession({ lessonId, onDone }: { lessonId: string; onDone: () => void }): LessonView {
  const learnerId = useActiveLearnerId();
  const curriculum = useQuranLessons();
  const completeMutation = useCompleteQuranLesson(learnerId);
  const lesson = curriculum.data?.lessons.find((l) => l.id === lessonId);

  const [stage, setStage] = useState<'teach' | 'practice' | 'apply' | 'done'>('teach');
  const [teachIndex, setTeachIndex] = useState(0);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [selectedWordIndex, setSelectedWordIndex] = useState<number | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [impact, setImpact] = useState<LessonImpact | null>(null);

  if (curriculum.error) {
    return { phase: 'error', retry: () => void curriculum.refetch() };
  }
  if (!curriculum.data) {
    return { phase: 'loading' };
  }
  if (!lesson) {
    return { phase: 'notfound' };
  }

  if (stage === 'teach') {
    const item = lesson.teach[teachIndex]!;
    return {
      phase: 'teach',
      lesson,
      index: teachIndex,
      total: lesson.teach.length,
      item,
      canPrev: teachIndex > 0,
      prev: () => setTeachIndex((i) => Math.max(0, i - 1)),
      next: () => {
        if (teachIndex + 1 < lesson.teach.length) setTeachIndex((i) => i + 1);
        else setStage('practice');
      },
    };
  }

  if (stage === 'practice') {
    const item = lesson.practice[practiceIndex]!;
    const answered = picked !== null;
    const wasRight = answered && picked === item.answer;
    const revealed = answered && !wasRight && attempts >= REVEAL_AFTER;
    const showExplanation = wasRight || revealed;
    const wrong = answered && !showExplanation;
    const tone: FeedbackTone = wasRight ? 'right' : revealed ? 'revealed' : wrong ? 'wrong' : 'idle';
    const status = wasRight ? copy.grammarRight : revealed ? copy.grammarRevealed : copy.grammarWrong;

    const options: DrillOptionView[] = item.options.map((label, i) => {
      let mark: OptionMark = null;
      if (answered && picked === i) mark = wasRight || revealed ? 'right' : 'wrong';
      else if (tried.includes(i)) mark = 'tried';
      return { label, mark, locked: answered || mark === 'tried' };
    });

    return {
      phase: 'practice',
      lesson,
      index: practiceIndex,
      total: lesson.practice.length,
      item,
      prompt: isolateArabic(item.prompt),
      options,
      feedback: {
        tone,
        status,
        showExplanation,
        body: showExplanation ? isolateArabic(item.explanation) : copy.grammarWrongNudge,
      },
      canRetry: wrong,
      canAdvance: showExplanation,
      pick: (option) => {
        if (answered || tried.includes(option)) return;
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        setPicked(option);
        if (option === item.answer) void haptics.success();
        else void haptics.warn();
      },
      retry: () => {
        if (!wrong || picked === null) return;
        setTried((prev) => (prev.includes(picked) ? prev : [...prev, picked]));
        setPicked(null);
      },
      next: () => {
        if (!showExplanation) return;
        setPicked(null);
        setTried([]);
        setAttempts(0);
        if (practiceIndex + 1 < lesson.practice.length) setPracticeIndex((i) => i + 1);
        else setStage('apply');
      },
    };
  }

  if (stage === 'apply') {
    return {
      phase: 'apply',
      lesson,
      apply: lesson.apply,
      selectedWordIndex,
      selectWord: (index) => {
        void haptics.select();
        setSelectedWordIndex((prev) => (prev === index ? null : index));
      },
      completing: completeMutation.isPending,
      completeError,
      complete: () => {
        if (completeMutation.isPending) return;
        setCompleteError(null);
        if (!learnerId) {
          void haptics.complete();
          setImpact(null);
          setStage('done');
          return;
        }
        void completeMutation
          .mutateAsync(lesson.id)
          .then((res) => {
            void haptics.complete();
            setImpact(res.impact ?? null);
            setStage('done');
          })
          .catch(() => {
            setCompleteError(copy.lessonSaveError);
          });
      },
    };
  }

  const stageTitle = curriculum.data.stages.find((s) => s.stage === lesson.stage)?.title;
  const inStage = curriculum.data.lessons.filter((l) => l.stage === lesson.stage).length;

  return {
    phase: 'done',
    lesson,
    place: stageTitle ? { n: lesson.order, total: inStage, stage: stageTitle } : null,
    occurrences: realOccurrences(lesson, impact),
    itemsAdded: impact && impact.itemsEnrolled > 0 ? impact.itemsEnrolled : null,
    finish: onDone,
  };
}
