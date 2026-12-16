import { router } from '../../navigation/router';
import { useMemo, useState } from 'react';
import { useChapters, useJuzs } from '../../api/queries';
import type { Chapter, Juz } from '../../api/types';
import { haptics } from '../../haptics';
import { usePlayRange, visibleVerseNow } from '../../state/playRange';
import { juzStart } from './JuzList';
import { surahChooserText as text } from './surahChooserText';
import { usePlayAction } from './usePlayAction';

export type Place = 'all' | 'makkah' | 'madinah';

/** Labels are getters, so each read follows the current Interface Language. */
export const PLACES: readonly { value: Place; label: string }[] = [
  { value: 'all', get label() { return text.placeAll; } },
  { value: 'makkah', get label() { return text.placeMakkan; } },
  { value: 'madinah', get label() { return text.placeMadinan; } },
];

/** Lower case with everything but letters and digits dropped, so "al kahf" finds "Al-Kahf". */
export const normQuery = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** A number finds the surahs whose number starts with it; words find a name or a meaning. */
export function filterSurahs(chapters: readonly Chapter[], query: string, place: Place): Chapter[] {
  const nq = normQuery(query);
  const numeric = /^\d+$/.test(nq);
  return chapters.filter((c) => {
    if (place !== 'all' && c.revelationPlace !== place) return false;
    if (!nq) return true;
    if (numeric) return String(c.id).startsWith(nq);
    return normQuery(c.nameSimple).includes(nq) || normQuery(c.translatedName).includes(nq);
  });
}

/** The first surah that begins at or after the start of juz `n`; null when the juz is unknown. */
export function juzTarget(juzs: readonly Juz[], n: number): number | null {
  const juz = juzs.find((z) => z.number === n);
  const start = juz ? juzStart(juz) : null;
  if (!start) return null;
  return start.verse <= 1 ? start.chapter : Math.min(start.chapter + 1, 114);
}

/** The juz the first ayah of surah `chapter` is in. */
export function juzOfSurah(juzs: readonly Juz[], chapter: number): number {
  let found = 1;
  for (const z of juzs) {
    const s = juzStart(z);
    if (s && (s.chapter < chapter || (s.chapter === chapter && s.verse <= 1)) && z.number > found) found = z.number;
  }
  return found;
}

/** Closes the sheet and moves the reader behind it to `path` (replace, so Back still leaves). */
export function goFromSheet(path: string) {
  void haptics.select();
  router.back();
  router.replace(path as never);
}

/** The state and the derived lists both variants of the chooser draw (React Native and SwiftUI). */
export function useSurahChooser() {
  const chapters = useChapters();
  const juzs = useJuzs();
  const current = usePlayRange((s) => s.chapter);
  const [query, setQueryText] = useState('');
  const [place, setPlaceValue] = useState<Place>('all');
  const [juz, setJuz] = useState(0);
  const [picked, setPicked] = useState(0);
  /** Bumped by every juz jump (so the list scrolls even to the same row twice). */
  const [jump, setJump] = useState<{ target: number; tick: number } | null>(null);
  /** Bumped whenever the search text is emptied from outside the field, so the field can reset. */
  const [clears, setClears] = useState(0);

  const all = chapters.data;
  const list = useMemo(() => (all ? filterSurahs(all, query, place) : []), [all, query, place]);
  const total = all?.length ?? 0;
  const filtered = normQuery(query) !== '' || place !== 'all';
  const now = all?.find((c) => c.id === current) ?? null;
  const nowAyah = now ? Math.min(Math.max(visibleVerseNow() ?? 1, 1), now.versesCount) : 1;
  const pickedSurah = all?.find((c) => c.id === picked) ?? null;

  return {
    chapters,
    juzNumbers: (juzs.data ?? []).map((z) => z.number),
    list,
    current,
    query,
    place,
    juz,
    picked,
    jump,
    clears,
    countText: list.length === total ? text.countAll(total) : text.countSome(list.length, total),
    now: filtered ? null : now,
    nowAyah,
    nowProgress: now ? nowAyah / now.versesCount : 0,
    pickedSurah,
    pickedSub: pickedSurah ? text.opensAt(pickedSurah.firstPage, juzOfSurah(juzs.data ?? [], pickedSurah.id)) : '',
    setQuery: (q: string) => {
      setQueryText(q);
      setJuz(0);
    },
    setPlace: (p: Place) => {
      void haptics.select();
      setPlaceValue(p);
      setJuz(0);
    },
    clear: () => {
      setQueryText('');
      setPlaceValue('all');
      setClears((n) => n + 1);
    },
    pick: (id: number) => {
      void haptics.select();
      setPicked(id);
    },
    jumpToJuz: (n: number) => {
      const target = juzTarget(juzs.data ?? [], n);
      if (target === null) return;
      void haptics.select();
      if (query !== '') setClears((c) => c + 1);
      setQueryText('');
      setPlaceValue('all');
      setJuz(n);
      setJump((j) => ({ target, tick: (j?.tick ?? 0) + 1 }));
    },
    openPicked: () => {
      if (pickedSurah) goFromSheet(`/reader/${pickedSurah.id}`);
    },
    about: () => {
      if (!current) return;
      void haptics.select();
      router.push(`/reader/info?chapter=${current}` as never);
    },
  };
}

export type SurahChooser = ReturnType<typeof useSurahChooser>;

/** "Play surah" on the Now reading card: the whole open surah, through the reader's own play action. */
export function usePlaySurah(chapter: number) {
  const action = usePlayAction(chapter, visibleVerseNow, 'surah');
  return {
    disabled: action.disabled,
    play: () => {
      void haptics.select();
      if (!action.mine) usePlayRange.getState().choose('surah');
      action.play();
    },
  };
}
