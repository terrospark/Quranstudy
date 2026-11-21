import { useEffect, useRef, useState } from 'react';
import { useWirdHistory } from '../../api/family';
import { useHifzDue } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useMe, useReflection, useWirds } from '../../api/queries';
import type { Chapter, WirdPortion } from '../../api/types';
import { copy } from '../../copy';
import { hijriDate } from '../prayer/hijri';
import { chapterOf } from '../reader/useVerse';
import { useReaderPosition } from '../../state/readerPosition';
import { portionTitle } from './portionTitle';
import { calculateQuarters, type QuartersProgress } from './quarters';
import { useReflectionText, type ReflectionText } from './useReflectionText';
import { haptics } from '../../haptics';

export function continuePath(portion: WirdPortion): string {
  const next = portion.keys.find((k) => !portion.done.includes(k));
  if (next) return `/reader/${chapterOf(next)}?verse=${Number(next.split(':')[1])}`;
  return `/reader/${chapterOf(portion.keys[0] ?? portion.from)}`;
}

const splitVerse = (key: string): [number, number] => {
  const [c, v] = key.split(':');
  return [Number(c) || 1, Number(v) || 1];
};

export interface TodayData {
  dateFormatted: string;
  activeId: string | null;
  meFailed: boolean;
  meError: Error | null;
  isLoading: boolean;
  heroTitle: string;
  heroSubtitle: string;
  buttonLabel: string;
  targetPath: string;
  hasGoal: boolean;
  quarters: QuartersProgress;
  dueCount: number;
  dueLabel: string;
  reflectionText: ReflectionText;
  reflectionQuote: string | null;
  reflectionRef: string | null;
  reflectionPath: string | null;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

export function useTodayData(): TodayData {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
  const day = now.toLocaleDateString('en-US', { day: 'numeric' });
  const month = now.toLocaleDateString('en-US', { month: 'short' });
  const hijri = hijriDate(now);
  const dateFormatted = `${weekday} ${day} ${month} · ${hijri.day} ${hijri.month}`;

  const me = useMe();
  const activeId = useActiveLearnerId();
  const learners = me.data?.learners ?? [];
  const ids = learners.map((l) => l.id);
  const wirds = useWirds(ids);
  const history = useWirdHistory(activeId, 7);
  const due = useHifzDue(activeId);
  const reflection = useReflection();
  const reflectionText = useReflectionText();
  const chapters = useChapters().data ?? [];
  const lastReaderPath = useReaderPosition((s) => s.lastReaderPath);

  const [refreshing, setRefreshing] = useState(false);

  const activeIndex = activeId ? ids.indexOf(activeId) : -1;
  const activeWird = activeIndex >= 0 ? wirds[activeIndex] : undefined;
  const meFailed = !me.data && !!me.error;
  const meError = me.error;
  const settled = wirds.every((w) => w.data || w.error);
  const isLoading = !me.data || !settled;

  const wirdState = activeWird?.data;
  const hasGoal = !!wirdState?.settings;
  const portion = wirdState?.portion ?? null;
  const todayCompleted = wirdState?.today.completed === true;

  // Portion complete single haptic
  const prevCompleted = useRef(todayCompleted);
  useEffect(() => {
    if (!prevCompleted.current && todayCompleted) {
      void haptics.complete();
    }
    prevCompleted.current = todayCompleted;
  }, [todayCompleted]);

  // Compute hero title & subtitle
  let heroTitle = 'Al-Fatihah 1–7';
  let heroSubtitle = 'Page 1 · about 3 minutes';
  let targetPath = lastReaderPath ?? '/reader/1';
  let buttonLabel: string = copy.continueReading;

  if (!hasGoal && wirdState) {
    heroTitle = copy.noGoal;
    heroSubtitle = 'Choose a daily reading goal to begin';
    buttonLabel = copy.setGoal;
    targetPath = `/family/${activeId ?? ''}`;
  } else if (portion) {
    heroTitle = portionTitle(portion.from, portion.to, chapters);
    const [c1] = splitVerse(portion.from);
    const chapter = chapters.find((c: Chapter) => c.id === c1);
    const page = chapter?.firstPage ?? 1;
    const count = portion.total || portion.keys.length || 1;
    const minutes = Math.max(1, Math.round(count * 0.45));
    heroSubtitle = `Page ${page} · about ${minutes} minutes`;
    targetPath = lastReaderPath ?? continuePath(portion);
    buttonLabel = copy.continueReading;
  } else if (lastReaderPath) {
    targetPath = lastReaderPath;
  }

  // Quarters
  const quarters = calculateQuarters(history.data, todayCompleted);

  // Due
  const dueCount = due.data?.length ?? 0;
  const dueLabel = dueCount === 1 ? '1 ayah due for review' : `${dueCount} ayahs due for review`;

  // Reflection
  let reflectionQuote: string | null = null;
  let reflectionRef: string | null = null;
  let reflectionPath: string | null = null;

  if (reflectionText.status === 'ready') {
    reflectionQuote = `“${reflectionText.translation}”`;
    reflectionRef = reflectionText.credit.split(' · ')[0] ?? '';
    if (reflection.data?.from) {
      const [c, v] = splitVerse(reflection.data.from);
      reflectionPath = `/reader/${c}?verse=${v}`;
    }
  }

  const refresh = async () => {
    setRefreshing(true);
    try {
      if (activeId) {
        await Promise.allSettled([
          ...wirds.map((w) => w.refetch()),
          history.refetch(),
          due.refetch(),
          reflection.refetch(),
        ]);
      } else {
        await Promise.allSettled([me.refetch(), reflection.refetch()]);
      }
    } finally {
      setRefreshing(false);
    }
  };

  return {
    dateFormatted,
    activeId,
    meFailed,
    meError,
    isLoading,
    heroTitle,
    heroSubtitle,
    buttonLabel,
    targetPath,
    hasGoal,
    quarters,
    dueCount,
    dueLabel,
    reflectionText,
    reflectionQuote,
    reflectionRef,
    reflectionPath,
    refreshing,
    refresh,
  };
}
