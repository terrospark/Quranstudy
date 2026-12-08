import { useState } from 'react';
import { useActiveLearnerId, useChapters, useReciters, useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { chapterAyahs, usePlayer, type PlayBounds, type PlayRange, type RangeExtra } from '../../audio/player';
import { copy } from '../../copy';
import { usePlayback, type PlaybackPrefs } from '../../state/playback';
import { usePlayRange, visibleVerseNow } from '../../state/playRange';
import { useSleepTimer, type SleepTimerOption } from '../../audio/sleepTimer';
import { pageRangeOf, stopAtOf } from './pageRange';
import { useReaderSettings } from './readerSettings';
import { usePlayAction } from './usePlayAction';

// The playback sheet's choices and actions, shared by its React Native and SwiftUI versions.

export const RANGES: { value: PlayRange; label: string }[] = [
  { value: 'ayah', get label() { return copy.playThisAyah; } },
  { value: 'from', get label() { return copy.playFromAyah; } },
  { value: 'page', get label() { return copy.playThisPage; } },
  { value: 'hizb', get label() { return copy.playToHizbEnd; } },
  { value: 'juz', get label() { return copy.playToJuzEnd; } },
  { value: 'surah', get label() { return copy.playWholeSurah; } },
  { value: 'custom', get label() { return copy.playCustom; } },
];
const times = <T extends number>(values: T[]) => values.map((value) => ({ value, get label() { return copy.times(value); } }));
export const REPEAT_AYAH = times<PlaybackPrefs['repeatAyah']>([1, 2, 3, 5]);
export const REPEAT_RANGE = times<PlaybackPrefs['repeatRange']>([1, 2, 3]);
export const TRANSLATION_AUDIO = [
  { value: 'off', get label() { return copy.translationAudioOff; } },
  { value: 'on', get label() { return copy.translationAudioOn; } },
] as const;
export const AUTO_ADVANCE = [
  { value: 'off', get label() { return copy.autoAdvanceOff; } },
  { value: 'on', get label() { return copy.autoAdvanceOn; } },
] as const;
export const SLEEP_TIMER_OPTIONS: { value: SleepTimerOption; label: string }[] = [
  { value: 'off', get label() { return copy.sleepTimerOff; } },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '60 min' },
  { value: 'surah', get label() { return copy.sleepTimerEndSurah; } },
];
export const RATES = times([0.5, 0.75, 1, 1.25, 1.5, 2]);

/**
 * The range this reader's recitation covers, read back as a choice; a whole surah when idle or
 * when another surah is playing.
 */
function currentRange(): PlayRange {
  const { range, chapter } = usePlayer.getState();
  const total = chapterAyahs().length;
  if (!range || total === 0 || chapter !== usePlayRange.getState().chapter) return 'surah';
  if (range.first === range.last && total > 1) return 'ayah';
  return range.first === 0 ? 'surah' : 'from';
}

/** The page's ayahs (around the one playing) and the custom range, for a page or custom choice. */
function extraFor(verses: readonly Verse[] | undefined, range?: PlayRange): RangeExtra {
  const key = usePlayer.getState().verseKey;
  const at = verses && key ? verses.findIndex((v) => v.verseKey === key) : -1;
  return {
    pageRange: verses && at >= 0 ? (pageRangeOf(verses, at) ?? undefined) : undefined,
    custom: usePlayRange.getState().custom ?? undefined,
    stopAt: verses && at >= 0 && range ? stopAtOf(verses, at, range) : undefined,
  };
}

/**
 * While this reader's chapter plays, starts it again at the current ayah so a new range or
 * repeat applies at once. While it is paused (or has ended), re-scopes it around the current
 * ayah without playing, so the next Play follows the new choice. Speed needs no restart: the
 * player applies it live.
 */
function restart(range: PlayRange, bounds: RangeExtra) {
  const player = usePlayer.getState();
  const list = chapterAyahs();
  if (player.chapter === null || list.length === 0) return;
  if (player.chapter !== usePlayRange.getState().chapter) return;
  if (!player.playing && !player.loading) {
    player.setRange(range, bounds);
    return;
  }
  if (player.verseKey === null) return;
  void player.playChapter(player.chapter, list, player.verseKey, { range, bounds });
}

export function usePlaybackSheet() {
  const learnerId = useActiveLearnerId();
  const prefs = usePlayback((s) => s.prefsFor(learnerId));
  const sleepTimer = useSleepTimer((s) => s.option);
  const sleepRemaining = useSleepTimer((s) => s.remainingMinutes);
  const setSleepTimer = useSleepTimer((s) => s.setOption);
  const canSetRate = usePlayer((s) => s.canSetRate);
  const playingKey = usePlayer((s) => s.verseKey);
  const playingChapter = usePlayer((s) => s.chapter);
  const readerChapter = usePlayRange((s) => s.chapter);
  const custom = usePlayRange((s) => s.custom);
  // Session only (not persisted): the choice sticks for the next Play of this chapter.
  const chosen = usePlayRange((s) => s.range);
  const [initial] = useState<PlayRange>(currentRange);
  const range = chosen ?? initial;

  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const translationId = useReaderSettings((s) => s.translationId);
  const reciterName =
    useReciters().data?.find(
      (r) => r.id === reciterId && r.kind === reciterKind && r.source === reciterSource,
    )?.name ?? '';
  const chapter = useChapters().data?.find((c) => c.id === readerChapter);
  const verses = useVerses(readerChapter ?? 0, translationId).data;
  const action = usePlayAction(readerChapter ?? 0, visibleVerseNow);

  const count = chapter?.versesCount ?? verses?.length ?? 0;
  const mine = playingChapter !== null && playingChapter === readerChapter;
  const playing = mine ? verses?.find((v) => v.verseKey === playingKey) : undefined;
  const bounds = custom ?? { first: 0, last: Math.max(count - 1, 0) };

  const chooseRange = (next: PlayRange) => {
    // Without a reader's chapter the choice could never apply; leave it.
    if (usePlayRange.getState().chapter === null) return;
    if (next === 'custom' && !usePlayRange.getState().custom) usePlayRange.getState().setCustom({ first: 0, last: Math.max(count - 1, 0) });
    usePlayRange.getState().choose(next);
    restart(next, extraFor(verses, next));
  };
  const choosePrefs = (partial: Partial<PlaybackPrefs>) => {
    if (!learnerId) return;
    usePlayback.getState().setPrefs(learnerId, partial);
    if (partial.repeatAyah !== undefined || partial.repeatRange !== undefined) restart(range, extraFor(verses, range));
  };

  // A custom range edited while it plays takes effect on the next press of the button.
  const customDiffers =
    action.mine && range === 'custom' && (usePlayer.getState().range?.first !== bounds.first || usePlayer.getState().range?.last !== bounds.last);
  const press = () => {
    if (customDiffers) {
      restart('custom', extraFor(verses));
      return;
    }
    action.play();
  };
  const label = action.playing && !customDiffers ? copy.pause : copy.play;


  const setFrom = (ayah: number) => usePlayRange.getState().setCustom({ first: ayah - 1, last: bounds.last });
  const setTo = (ayah: number) => usePlayRange.getState().setCustom({ first: bounds.first, last: ayah - 1 });

  return {
    /** "Currently on: Surah … verse N | Page P", or null without the surah's data. */
    /** The open surah's name, once the surah list has loaded. */
    surahName: chapter?.nameSimple ?? null,
    positionLine: chapter ? copy.currentlyOn(chapter.nameSimple, playing?.verseNumber, playing?.pageNumber) : null,
    reciterName,
    range,
    chooseRange,
    /** Ayat in the open surah; 0 while unknown. */
    count,
    bounds: bounds as PlayBounds,
    setFrom,
    setTo,
    canSetRate,
    prefs,
    /** Repeat and speed are stored per learner; false for a guest. */
    canSetPrefs: learnerId !== null,
    choosePrefs,
    sleepTimer,
    sleepRemaining,
    setSleepTimer,
    primaryLabel: label,
    primaryDisabled: action.disabled,
    press,
  };
}
