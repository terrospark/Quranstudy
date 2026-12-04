import { useMemo } from 'react';
import { useChapters, useVerses } from '../../api/queries';
import { copy } from '../../copy';
import { MAX_PASSAGE_AYAT, passageFromVerses, type PassageRange } from '../recite/recitePassage';
import type { RecitePassage, RecitePassageView } from '../recite/useRecitePassage';

/** At most `MAX_PASSAGE_AYAT` ayat from `from`; a range that runs backwards becomes the one ayah. */
export function clampRange(range: PassageRange): PassageRange {
  const from = Math.max(1, Math.trunc(range.from) || 1);
  const to = Math.min(Math.max(Math.trunc(range.to) || from, from), from + MAX_PASSAGE_AYAT - 1);
  return { chapter: range.chapter, from, to };
}

/**
 * The words of a chosen range, as Recite loads them: the surah's verses, then the chosen ayat.
 * Nothing is fetched while `range` is null. A range longer than ten ayat is cut to its first ten.
 */
export function useTestPassage(range: PassageRange | null): RecitePassageView {
  const chapters = useChapters();
  const verses = useVerses(range?.chapter ?? 0);
  const clamped = useMemo(() => (range ? clampRange(range) : null), [range]);

  const passage = useMemo<RecitePassage | null>(() => {
    if (!clamped || !verses.data) return null;
    const name = chapters.data?.find((c) => c.id === clamped.chapter)?.nameSimple;
    return passageFromVerses(clamped, verses.data, name ?? copy.surahNumber(clamped.chapter));
  }, [clamped, verses.data, chapters.data]);

  const failed = !!clamped && (verses.data === undefined ? verses.isError : !passage);
  const retry = () => {
    if (failed) void verses.refetch();
  };

  if (passage) return { status: 'ready', passage, retry };
  if (failed) return { status: 'error', passage: null, retry };
  return { status: 'loading', passage: null, retry };
}
