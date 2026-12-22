import { useMemo } from 'react';
import { useHifz, useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useMe, useVerseRange } from '../../api/queries';
import { copy } from '../../copy';
import { useReciteChoice } from './reciteChoice';
import { passageFromVerses, pickPassage } from './recitePassage';

export interface RecitePassage {
  chapter: number;
  surahName: string;
  from: number;
  to: number;
  /** Each word's text is the API's own, untouched. */
  /** `codeV2`: the word's glyph in that page's font. `page`: the printed (QCF V2) page the word sits on; always set from the API (optional only for fixtures). */
  ayat: {
    verseKey: string;
    number: number;
    words: { text: string; key: string; audioUrl: string | null; page?: number; codeV2?: string }[];
  }[];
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
  const chosen = useReciteChoice((s) => s.chapter);
  const chosenSurah = chosen ? chapters.data?.find((c) => c.id === chosen) : undefined;

  // A guest has no memorizing to wait for; a signed-in learner's must arrive before choosing.
  const whoKnown = !!learnerId || !me.isLoading;
  const marksKnown = !learnerId || (progress.data !== undefined && due.data !== undefined);
  // A chosen surah needs its length before a range can be cut from it.
  const surahKnown = !chosen || !!chosenSurah;
  const surahId = chosenSurah?.id;
  const surahCount = chosenSurah?.versesCount;
  const range = useMemo(
    () =>
      whoKnown && marksKnown && surahKnown
        ? pickPassage(
            learnerId ? progress.data ?? [] : [],
            learnerId ? (due.data ?? []).map((a) => a.verseKey) : [],
            surahId && surahCount ? { id: surahId, versesCount: surahCount } : undefined,
          )
        : null,
    [whoKnown, marksKnown, surahKnown, learnerId, progress.data, due.data, surahId, surahCount],
  );
  const verses = useVerseRange(range?.chapter ?? 0, range?.from ?? 0, range?.to ?? 0);

  const passage = useMemo<RecitePassage | null>(() => {
    if (!range || !verses.data) return null;
    const name = chapters.data?.find((c) => c.id === range.chapter)?.nameSimple;
    return passageFromVerses(range, verses.data, name ?? copy.surahNumber(range.chapter));
  }, [range, verses.data, chapters.data]);

  const progressFailed = !!learnerId && progress.data === undefined && progress.isError;
  const dueFailed = !!learnerId && due.data === undefined && due.isError;
  const chaptersFailed = !!chosen && !chosenSurah && chapters.isError;
  const versesFailed = !!range && (verses.data === undefined ? verses.isError : !passage);

  const retry = () => {
    if (progressFailed) void progress.refetch();
    if (dueFailed) void due.refetch();
    if (versesFailed) void verses.refetch();
    if (chaptersFailed) void chapters.refetch();
  };

  if (passage) return { status: 'ready', passage, retry };
  if (progressFailed || dueFailed || versesFailed || chaptersFailed) return { status: 'error', passage: null, retry };
  return { status: 'loading', passage: null, retry };
}
