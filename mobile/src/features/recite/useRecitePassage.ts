import { useMemo } from 'react';
import { useHifz, useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useMe, useVerses } from '../../api/queries';
import { copy } from '../../copy';
import { pickPassage } from './recitePassage';

export interface RecitePassage {
  chapter: number;
  surahName: string;
  from: number;
  to: number;
  /** Each word's text is the API's own, untouched. */
  ayat: { verseKey: string; number: number; words: { text: string; key: string }[] }[];
}

export interface RecitePassageView {
  status: 'loading' | 'error' | 'ready';
  passage: RecitePassage | null;
  retry: () => void;
}

/** The passage the Memorize tab asks the learner to recite, with its words. */
export function useRecitePassage(): RecitePassageView {
  const learnerId = useActiveLearnerId();
  const me = useMe();
  const progress = useHifz(learnerId);
  const due = useHifzDue(learnerId);
  const chapters = useChapters();

  // A guest has no memorizing to wait for; a signed-in learner's must arrive before choosing.
  const whoKnown = !!learnerId || !me.isLoading;
  const marksKnown = !learnerId || (progress.data !== undefined && due.data !== undefined);
  const range = useMemo(
    () =>
      whoKnown && marksKnown
        ? pickPassage(learnerId ? progress.data ?? [] : [], learnerId ? (due.data ?? []).map((a) => a.verseKey) : [])
        : null,
    [whoKnown, marksKnown, learnerId, progress.data, due.data],
  );
  const verses = useVerses(range?.chapter ?? 0);

  const passage = useMemo<RecitePassage | null>(() => {
    if (!range || !verses.data) return null;
    const ayat = verses.data
      .filter((v) => v.verseNumber >= range.from && v.verseNumber <= range.to)
      .map((v) => ({
        verseKey: v.verseKey,
        number: v.verseNumber,
        words: v.words
          .filter((w) => w.charType === 'word')
          .map((w) => ({ text: w.textUthmani, key: `${v.verseKey}:${w.position}` })),
      }));
    if (ayat.length !== range.to - range.from + 1) return null;
    const name = chapters.data?.find((c) => c.id === range.chapter)?.nameSimple;
    return { ...range, surahName: name ?? copy.surahNumber(range.chapter), ayat };
  }, [range, verses.data, chapters.data]);

  const progressFailed = !!learnerId && progress.data === undefined && progress.isError;
  const dueFailed = !!learnerId && due.data === undefined && due.isError;
  const versesFailed = !!range && (verses.data === undefined ? verses.isError : !passage);

  const retry = () => {
    if (progressFailed) void progress.refetch();
    if (dueFailed) void due.refetch();
    if (versesFailed) void verses.refetch();
  };

  if (passage) return { status: 'ready', passage, retry };
  if (progressFailed || dueFailed || versesFailed) return { status: 'error', passage: null, retry };
  return { status: 'loading', passage: null, retry };
}
