import { useMemo } from 'react';
import { useHifz, useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../api/queries';
import { useHabitConsistency } from '../../api/habits';
import { useReadingStats } from '../../api/reading';
import { useKhatmStore } from './khatmStore';
import type { DayReviewStat } from './WeeklyReviewChart';
import type { MemorizedSurahItem } from './MemorizedSurahList';
import type { Chapter } from '../../api/types';

/** Helper to find the chapter for a page number (1..604). */
export function chapterForPage(page: number, chapters: Chapter[]): number {
  if (!chapters || chapters.length === 0) return 1;
  let candidate = chapters[0]?.id ?? 1;
  for (const c of chapters) {
    if (c.firstPage <= page) {
      candidate = c.id;
    } else {
      break;
    }
  }
  return candidate;
}

export function useHifzData() {
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const chapters = useChapters();
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  const hifz = useHifz(learnerId);
  const consistency = useHabitConsistency(learnerId);
  const readingStats = useReadingStats(learnerId);

  const localKhatm = useKhatmStore();

  const dueCount = due.data?.length ?? 0;

  // Compute set of memorized pages
  const memorizedPages = useMemo(() => {
    const pages = new Set<number>(localKhatm.memorizedPages);
    const chapterList = chapters.data ?? [];
    if (chapterList.length === 0) return pages;

    // From ayah progress
    if (hifz.data) {
      for (const item of hifz.data) {
        if (item.status === 'memorized') {
          const ch = chapterList.find((c) => c.id === item.chapter);
          if (ch) {
            const nextCh = chapterList.find((c) => c.id === item.chapter + 1);
            const startP = ch.firstPage;
            const endP = nextCh ? nextCh.firstPage - 1 : 604;
            const numPages = Math.max(1, endP - startP + 1);
            const verseNum = Number(item.verseKey.split(':')[1]) || 1;
            const pageOffset = Math.min(
              numPages - 1,
              Math.floor(((verseNum - 1) / Math.max(1, ch.versesCount)) * numPages),
            );
            pages.add(startP + pageOffset);
          }
        }
      }
    }

    // From summary chapters that are fully memorized
    if (summary.data?.chapters) {
      for (const [chIdStr, cnt] of Object.entries(summary.data.chapters)) {
        const chId = Number(chIdStr);
        const ch = chapterList.find((c) => c.id === chId);
        if (ch && cnt.memorized >= ch.versesCount) {
          const nextCh = chapterList.find((c) => c.id === chId + 1);
          const startP = ch.firstPage;
          const endP = nextCh ? nextCh.firstPage - 1 : 604;
          for (let p = startP; p <= endP; p++) {
            pages.add(p);
          }
        }
      }
    }

    return pages;
  }, [localKhatm.memorizedPages, chapters.data, hifz.data, summary.data]);

  // Compute set of read pages
  const readPages = useMemo(() => {
    const pages = new Set<number>(localKhatm.readPages);
    const chapterList = chapters.data ?? [];
    if (chapterList.length === 0) return pages;

    // From reading stats
    if (readingStats.data?.chapters) {
      for (const readCh of readingStats.data.chapters) {
        if (readCh.read > 0) {
          const ch = chapterList.find((c) => c.id === readCh.chapter);
          if (ch) {
            const nextCh = chapterList.find((c) => c.id === readCh.chapter + 1);
            const startP = ch.firstPage;
            const endP = nextCh ? nextCh.firstPage - 1 : 604;
            const numPages = Math.max(1, endP - startP + 1);
            const lastVerse = readCh.lastVerse || readCh.read;
            const pageOffset = Math.min(
              numPages - 1,
              Math.floor(((lastVerse - 1) / Math.max(1, ch.versesCount)) * numPages),
            );
            for (let p = startP; p <= startP + pageOffset; p++) {
              pages.add(p);
            }
          }
        }
      }
    }

    // Also any memorized page was read
    for (const p of memorizedPages) {
      pages.add(p);
    }

    return pages;
  }, [localKhatm.readPages, chapters.data, readingStats.data, memorizedPages]);

  // 7-day weekly review chart
  const weeklyReviews = useMemo((): DayReviewStat[] => {
    const daysName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const consistencyDays = consistency.data?.days ?? [];

    if (consistencyDays.length >= 7) {
      return consistencyDays.slice(-7).map((d) => {
        const dateObj = new Date(d.date);
        const dayLetter = isNaN(dateObj.getTime()) ? 'D' : daysName[dateObj.getDay()][0];
        return {
          day: dayLetter,
          count: d.ayahs_read,
          date: d.date,
        };
      });
    }

    // Fallback: 7 days of the current week
    const now = new Date();
    const result: DayReviewStat[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayLetter = daysName[d.getDay()][0];
      const iso = d.toISOString().split('T')[0];
      const match = consistencyDays.find((cd) => cd.date === iso);
      result.push({
        day: dayLetter,
        count: match?.ayahs_read ?? 0,
        date: iso,
      });
    }
    return result;
  }, [consistency.data]);

  // Memorized surahs list
  const memorizedSurahs = useMemo((): MemorizedSurahItem[] => {
    const chapterList = chapters.data ?? [];
    const chMap = summary.data?.chapters ?? {};
    const result: MemorizedSurahItem[] = [];

    for (const ch of chapterList) {
      const stats = chMap[ch.id];
      const memCount = stats?.memorized ?? 0;
      const learnCount = stats?.learning ?? 0;
      if (memCount > 0 || learnCount > 0) {
        result.push({
          chapter: ch,
          memorizedCount: memCount,
          learningCount: learnCount,
        });
      }
    }

    // If empty, show recommended starter surahs (1, 112, 113, 114, 67)
    if (result.length === 0 && chapterList.length > 0) {
      const starterIds = [1, 112, 113, 114, 67];
      for (const id of starterIds) {
        const ch = chapterList.find((c) => c.id === id);
        if (ch) {
          result.push({
            chapter: ch,
            memorizedCount: 0,
            learningCount: 0,
          });
        }
      }
    }

    return result;
  }, [chapters.data, summary.data]);

  const refetch = async () => {
    await Promise.allSettled(
      learnerId
        ? [
            summary.refetch(),
            due.refetch(),
            hifz.refetch(),
            consistency.refetch(),
            readingStats.refetch(),
          ]
        : [me.refetch()],
    );
  };

  return {
    me,
    learnerId,
    chapters,
    summary,
    due,
    dueCount,
    memorizedPages,
    readPages,
    weeklyReviews,
    memorizedSurahs,
    refetch,
  };
}
