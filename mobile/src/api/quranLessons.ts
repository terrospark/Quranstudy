import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { LIVE_STALE_MS } from './queries';
import { createRequestId, writeOrQueue } from '../sync/queue';

export interface LessonSegment {
  arabic: string;
  role: 'preposition' | 'noun' | 'article' | 'pronoun' | 'verb' | 'particle';
  gloss: string;
}

export interface RootSiblingItem {
  lemma: string;
  meaning: string;
  known?: boolean;
}

export interface TeachItem {
  id: string;
  arabic: string;
  /** Where these words stand in the Mushaf ("surah:ayah:word"); none for a gap or bare root letters. */
  places?: string[];
  transliteration: string;
  meaning: string;
  root?: string;
  rootOccurrences?: number;
  rootSiblings?: RootSiblingItem[];
  segments: LessonSegment[];
  grammarNote: string;
}

export interface SurahComprehension {
  chapter: number;
  name: string;
  arabicName: string;
  knownTokens: number;
  totalTokens: number;
  percent: number;
}

export interface LessonImpact {
  corpusOccurrences: number;
  rootsUnlocked: string[];
  itemsEnrolled: number;
}

export interface LessonPracticeItem {
  id: string;
  prompt: string;
  arabic: string;
  /** Where these words stand in the Mushaf ("surah:ayah:word"); none for a gap or bare root letters. */
  places?: string[];
  options: string[];
  answer: number;
  explanation: string;
}

export interface ApplyWordGloss {
  arabic: string;
  gloss: string;
  root?: string;
  known: boolean;
}

export interface UnlockedAyah {
  chapter: number;
  verse: number;
  verseKey: string;
  caption: string;
}

export interface ApplyStep {
  chapter: number;
  verse: number;
  verseKey: string;
  caption: string;
  translation: string;
  words: ApplyWordGloss[];
}

export interface QuranLesson {
  id: string;
  stage: number;
  order: number;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  teach: TeachItem[];
  practice: LessonPracticeItem[];
  apply: ApplyStep;
  unlockedAyahs?: UnlockedAyah[];
}

export interface QuranLessonStage {
  stage: number;
  title: string;
  description: string;
}

export interface QuranLessonCurriculum {
  version: number;
  stages: QuranLessonStage[];
  lessons: QuranLesson[];
}

export const quranLessonsKey = () => ['quran-lessons'] as const;
export const quranLessonProgressKey = (learnerId: string | null) =>
  ['quran-lesson-progress', learnerId] as const;
export const unlockedAyahsKey = (learnerId: string | null) =>
  ['quran-lesson-unlocked', learnerId] as const;

export function useQuranLessons() {
  return useQuery({
    queryKey: quranLessonsKey(),
    staleTime: 60 * 60 * 1000,
    queryFn: ({ signal }) => api<QuranLessonCurriculum>('/v1/quran-lessons', { signal }),
  });
}

export const quranLessonProgressPath = (learnerId: string) => `/v1/learners/${learnerId}/quran-lessons`;

export const quranLessonProgressQuery = (learnerId: string | null) => ({
  queryKey: quranLessonProgressKey(learnerId),
  enabled: Boolean(learnerId),
  staleTime: LIVE_STALE_MS,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api<{ completedIds: string[] }>(quranLessonProgressPath(learnerId!), { signal }),
});

export function useQuranLessonProgress(learnerId: string | null) {
  return useQuery(quranLessonProgressQuery(learnerId));
}

export function useUnlockedAyahs(learnerId: string | null) {
  return useQuery({
    queryKey: unlockedAyahsKey(learnerId),
    enabled: Boolean(learnerId),
    staleTime: LIVE_STALE_MS,
    queryFn: ({ signal }) =>
      api<{ unlockedAyahs: UnlockedAyah[]; surahComprehension?: SurahComprehension[] }>(
        `/v1/learners/${learnerId}/quran-lessons/unlocked`,
        { signal },
      ),
  });
}

export interface CompleteLessonResult {
  completedIds: string[];
  enrolledCount?: number;
  impact?: LessonImpact;
  /** True when the phone was offline: the save is queued and is sent when it reconnects. */
  queued?: boolean;
}

export function useCompleteQuranLesson(learnerId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (lessonId: string): Promise<CompleteLessonResult> => {
      if (!learnerId) throw new ApiError(0, 'no_learner', 'Choose a learner first.');
      const path = `/v1/learners/${learnerId}/quran-lessons/${encodeURIComponent(lessonId)}/complete`;
      const before = qc.getQueryData<{ completedIds?: string[] }>(quranLessonProgressKey(learnerId));
      const completedIds = [...new Set([...(before?.completedIds ?? []), lessonId])];
      const { result, queued } = await writeOrQueue<CompleteLessonResult>(
        { type: 'quran_lesson_complete', path, method: 'POST', body: {}, learnerId, requestId: createRequestId() },
        () => api<CompleteLessonResult>(path, { method: 'POST', body: {} }),
        { completedIds },
      );
      return { ...result, queued };
    },
    onSuccess: ({ queued, ...data }) => {
      qc.setQueryData(quranLessonProgressKey(learnerId), data);
      if (queued) return;
      void qc.invalidateQueries({ queryKey: ['grammar-progress', learnerId] });
      void qc.invalidateQueries({ queryKey: ['vocab-summary', learnerId] });
      void qc.invalidateQueries({ queryKey: unlockedAyahsKey(learnerId) });
    },
  });
}
