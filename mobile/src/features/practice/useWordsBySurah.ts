import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { useState } from 'react';
import { useActiveLearnerId, useChapters } from '../../api/queries';
import { recentReads, useReadingStats } from '../../api/reading';
import type { ChapterRead } from '../../api/types';
import { withSessionLength } from '../settings/studyPrefs';

export interface Choice {
  chapter: number;
  from: number;
  to: number;
}

export interface RecentReading {
  read: ChapterRead;
  name: string;
  selected: boolean;
  choose: () => void;
}

/** The surah picker's state: recent readings, a custom range with clamped steppers, and Start. */
export function useWordsBySurah() {
  const learnerId = useActiveLearnerId();
  const stats = useReadingStats(learnerId);
  const chapters = useChapters();
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [customChapter, setCustomChapter] = useState(1);
  const [customFrom, setCustomFrom] = useState(1);
  const [customTo, setCustomTo] = useState(1);
  const versesCountOf = (chapter: number) => chapters.data?.find((c) => c.id === chapter)?.versesCount ?? 286;

  const applyCustom = (chapter: number, from: number, to: number) => {
    const vc = versesCountOf(chapter);
    const clampedFrom = Math.min(Math.max(from, 1), vc);
    const clampedTo = Math.max(clampedFrom, Math.min(to, vc));
    setCustomChapter(chapter);
    setCustomFrom(clampedFrom);
    setCustomTo(clampedTo);
    setChosen({ chapter, from: clampedFrom, to: clampedTo });
  };

  const recents: RecentReading[] = recentReads(stats.data, 5).map((r) => ({
    read: r,
    name: chapters.data?.find((c) => c.id === r.chapter)?.nameSimple ?? copy.surahNumber(r.chapter),
    selected: chosen?.chapter === r.chapter && chosen.from === 1 && chosen.to === r.lastVerse,
    choose: () => {
      setChosen({ chapter: r.chapter, from: 1, to: r.lastVerse });
      setCustomChapter(r.chapter);
      setCustomFrom(1);
      setCustomTo(r.lastVerse);
    },
  }));

  return {
    recents,
    custom: {
      chapter: customChapter,
      from: customFrom,
      to: customTo,
      versesCount: versesCountOf(customChapter),
      setChapter: (n: number) => applyCustom(n, customFrom, customTo),
      setFrom: (n: number) => applyCustom(customChapter, n, customTo),
      setTo: (n: number) => applyCustom(customChapter, customFrom, n),
    },
    chosen,
    canStart: chosen !== null,
    start: () => {
      if (chosen) router.push(withSessionLength(`/practice/length?mode=meaning&chapter=${chosen.chapter}&from=${chosen.from}&to=${chosen.to}`) as never);
    },
    back: () => (router.canGoBack() ? router.back() : router.replace('/learn')),
  };
}
