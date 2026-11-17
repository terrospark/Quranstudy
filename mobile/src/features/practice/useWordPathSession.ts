import { useMemo, useRef, useState } from 'react';
import { useActiveLearnerId, useVerses } from '../../api/queries';
import { useAyahRoots, useRoot } from '../../api/roots';
import {
  createReviewRequestId,
  useSetNewWordsPerDay,
  useReviewWord,
  useStartWord,
  useVocabDue,
  useWordPath,
  type WordPathItem,
  type WordRating,
} from '../../api/vocab';
import type { Verse, Word } from '../../api/types';

export const WORD_PATH_STAGES = [50, 150, 300, 500] as const;
export type WordPathStageCount = (typeof WORD_PATH_STAGES)[number];
export type WordPathMode = 'path' | 'review';

export function stageLabel(count: WordPathStageCount) {
  return `First ${count}`;
}

function chapterFromLocation(location: string) {
  const chapter = Number(location.split(':')[0]);
  return Number.isInteger(chapter) && chapter >= 1 && chapter <= 114 ? chapter : 0;
}

function verseKeyFromLocation(location: string) {
  const [chapter, verse] = location.split(':');
  return chapter && verse ? `${chapter}:${verse}` : '';
}

function targetWord(verse: Verse | undefined, location: string): Word | undefined {
  return verse?.words.find((word) => word.location === location && word.charType === 'word');
}

/** Shared data and transitions for the React Native and SwiftUI Word Path renderers. */
export function useWordPathSession() {
  const learnerId = useActiveLearnerId();
  const [stage, setStage] = useState<WordPathStageCount>(50);
  const [mode, setMode] = useState<WordPathMode>('path');
  const [selectedLemma, setSelectedLemma] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState<Set<string>>(() => new Set());
  const [saveError, setSaveError] = useState<Error | null>(null);
  const [pendingRating, setPendingRating] = useState<WordRating | null>(null);
  const requestRef = useRef<{ lemma: string; rating: WordRating; id: string } | null>(null);

  const path = useWordPath(learnerId, stage);
  const due = useVocabDue(learnerId);
  const items = useMemo(() => path.data?.pages.flatMap((page) => page.items) ?? [], [path.data]);
  const selectedPathItem = items.find((item) => item.lemma === selectedLemma) ?? null;
  const currentDue = due.data?.due.find((item) => !reviewed.has(item.lemma)) ?? null;
  const location = mode === 'review' ? (currentDue?.example ?? '') : (selectedPathItem?.example ?? '');
  const verseKey =
    mode === 'review'
      ? verseKeyFromLocation(location)
      : (selectedPathItem?.verseKey ?? verseKeyFromLocation(location));
  const chapter = chapterFromLocation(location);
  const verses = useVerses(chapter);
  const verse = verses.data?.find((item) => item.verseKey === verseKey);
  const word = targetWord(verse, location);
  const ayahRoots = useAyahRoots(verseKey, !!verseKey);
  const pathRoot = selectedPathItem?.root ?? '';
  const rootLetters =
    pathRoot || ayahRoots.data?.find((root) => root.location === location)?.root?.letters || '';
  const root = useRoot(rootLetters);
  const start = useStartWord(learnerId);
  const review = useReviewWord(learnerId);
  const setNewWordsPerDayMutation = useSetNewWordsPerDay(learnerId);
  const pathSummary = path.data?.pages[0];

  const selectStage = (next: WordPathStageCount) => {
    setStage(next);
    setSelectedLemma(null);
    setRevealed(false);
    start.reset();
  };

  const selectMode = (next: WordPathMode) => {
    setMode(next);
    setSelectedLemma(null);
    setRevealed(false);
  };

  const selectWord = (item: WordPathItem) => {
    setSelectedLemma(item.lemma);
    setRevealed(false);
    start.reset();
  };

  const reveal = () => setRevealed(true);

  const startWord = () => {
    if (!selectedPathItem || !learnerId || !location || (pathSummary?.remainingToday ?? 10) <= 0) return;
    start.mutate({ lemma: selectedPathItem.lemma, example: location });
  };

  const rate = async (rating: WordRating) => {
    if (!currentDue || !revealed || !learnerId) return;
    let attempt = requestRef.current;
    if (!attempt || attempt.lemma !== currentDue.lemma || attempt.rating !== rating) {
      attempt = { lemma: currentDue.lemma, rating, id: createReviewRequestId() };
      requestRef.current = attempt;
    }
    setSaveError(null);
    setPendingRating(rating);
    try {
      await review.mutateAsync({ lemma: currentDue.lemma, rating, requestId: attempt.id });
      setReviewed((previous) => new Set(previous).add(currentDue.lemma));
      requestRef.current = null;
      setPendingRating(null);
      setRevealed(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error : new Error('Could not save this review.'));
    }
  };

  const retryRate = () => {
    if (pendingRating) return rate(pendingRating);
    return Promise.resolve();
  };

  const stageStatuses = pathSummary?.stages ?? [];
  const activeStageStatus = stageStatuses.find((item) => item.count === stage);

  return {
    learnerId,
    mode,
    selectMode,
    stage,
    stages: stageStatuses,
    activeStageStatus,
    selectStage,
    items,
    pathTotal: path.data?.pages[0]?.stageTotal ?? 0,
    newWordsPerDay: pathSummary?.newWordsPerDay ?? 10,
    newWordsRemainingToday: pathSummary?.remainingToday ?? 10,
    setNewWordsPerDay: (value: number) => {
      if (!setNewWordsPerDayMutation.isPending && value >= 0 && value <= 50) {
        setNewWordsPerDayMutation.mutate(value);
      }
    },
    settingError: setNewWordsPerDayMutation.error,
    settingPending: setNewWordsPerDayMutation.isPending,
    pathLoading: path.isLoading,
    pathError: path.error,
    retryPath: () => void path.refetch(),
    hasMore: !!path.hasNextPage,
    loadMore: () => {
      if (path.hasNextPage && !path.isFetchingNextPage) void path.fetchNextPage();
    },
    selectedPathItem,
    selectWord,
    currentDue,
    remainingDue: Math.max(0, (due.data?.due.length ?? 0) - reviewed.size),
    dueLoading: due.isLoading,
    dueError: due.error,
    retryDue: () => void due.refetch(),
    revealed,
    reveal,
    verse,
    versesLoading: !!chapter && verses.isLoading,
    versesError: verses.error,
    retryVerses: () => void verses.refetch(),
    word,
    root: root.data,
    rootLetters,
    rootLoading: !!rootLetters && root.isLoading,
    startWord,
    startPending: start.isPending,
    startError: start.error,
    startErrorCode:
      start.error && 'code' in start.error && typeof start.error.code === 'string'
        ? start.error.code
        : undefined,
    startSuccess: selectedPathItem ? start.isSuccess || selectedPathItem.state !== 'new' : false,
    rate,
    retryRate,
    reviewPending: review.isPending,
    saveError,
    pendingRating,
  };
}
