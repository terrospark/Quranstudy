import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useActiveLearnerId, useChapters, useReciters, useVerses } from '../../api/queries';
import type { Verse } from '../../api/types';
import { chapterAyahs, usePlayer, type PlayRange, type RangeExtra } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayback, type PlaybackPrefs } from '../../state/playback';
import { usePlayRange, visibleVerseNow } from '../../state/playRange';
import { useJariya } from '../../theme/theme';
import { Chips } from '../../ui/Chips';
import { Icon } from '../../ui/icons';
import { Slider } from '../../ui/native/Slider';
import { pageRangeOf } from './pageRange';
import { useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';
import { usePlayAction } from './usePlayAction';

const RANGES: { value: PlayRange; label: string }[] = [
  { value: 'ayah', label: copy.playThisAyah },
  { value: 'from', label: copy.playFromAyah },
  { value: 'page', label: copy.playThisPage },
  { value: 'surah', label: copy.playWholeSurah },
  { value: 'custom', label: copy.playCustom },
];
const times = <T extends number>(values: T[]) => values.map((value) => ({ value, label: copy.times(value) }));
const REPEAT_AYAH = times<PlaybackPrefs['repeatAyah']>([1, 2, 3, 5]);
const REPEAT_RANGE = times<PlaybackPrefs['repeatRange']>([1, 2, 3]);
const RATES = times([0.5, 0.75, 1, 1.25, 1.5, 2]);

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
function extraFor(verses: readonly Verse[] | undefined): RangeExtra {
  const key = usePlayer.getState().verseKey;
  const at = verses && key ? verses.findIndex((v) => v.verseKey === key) : -1;
  return {
    pageRange: verses && at >= 0 ? (pageRangeOf(verses, at) ?? undefined) : undefined,
    custom: usePlayRange.getState().custom ?? undefined,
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

/** A labelled number with a minus and a plus, clamped to `min..max`. */
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const j = useJariya();
  const lower = label.toLowerCase();
  const step = (d: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + d));
    if (next === value) return;
    void haptics.select();
    onChange(next);
  };
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: String(value) }} style={styles.stepper}>
      <Text maxFontSizeMultiplier={1.3} style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${lower}`} accessibilityState={{ disabled: value <= min }} onPress={() => step(-1)} style={styles.step}>
        <Text style={[styles.glyph, { color: j.ink }]}>−</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={1.3} style={[styles.number, { color: j.ink }]}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${lower}`} accessibilityState={{ disabled: value >= max }} onPress={() => step(1)} style={styles.step}>
        <Text style={[styles.glyph, { color: j.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

export function PlaybackSheet() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const prefs = usePlayback((s) => s.prefsFor(learnerId));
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
  const translationId = useReaderSettings((s) => s.translationId);
  const reciterName = useReciters().data?.find((r) => r.id === reciterId)?.name ?? '';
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
    restart(next, extraFor(verses));
  };
  const choosePrefs = (partial: Partial<PlaybackPrefs>) => {
    if (!learnerId) return;
    usePlayback.getState().setPrefs(learnerId, partial);
    if (partial.repeatAyah !== undefined || partial.repeatRange !== undefined) restart(range, extraFor(verses));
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

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      {chapter && (
        <Text maxFontSizeMultiplier={1.3} style={[styles.position, { color: j.soft }]}>
          {copy.currentlyOn(chapter.nameSimple, playing?.verseNumber, playing?.pageNumber)}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${copy.reciter}, ${reciterName}`}
        onPress={() => router.push('/reader/reciter')}
        style={[sheet.row, styles.reciter, { borderColor: j.outline }]}
      >
        <Text style={[sheet.rowText, { color: j.muted, flex: 0 }]}>{copy.reciter}</Text>
        <Text numberOfLines={1} style={[sheet.rowText, { color: j.ink, textAlign: 'right' }]}>{reciterName}</Text>
        <Icon name="chevron" color={j.soft} size={18} />
      </Pressable>

      <Chips label={copy.playRange} options={RANGES} value={range} onChange={chooseRange} />
      {range === 'custom' && count > 0 && (
        <View style={styles.custom}>
          <Stepper
            label={copy.fromAyah}
            value={bounds.first + 1}
            min={1}
            max={bounds.last + 1}
            onChange={(v) => usePlayRange.getState().setCustom({ first: v - 1, last: bounds.last })}
          />
          <Stepper
            label={copy.toAyah}
            value={bounds.last + 1}
            min={bounds.first + 1}
            max={count}
            onChange={(v) => usePlayRange.getState().setCustom({ first: bounds.first, last: v - 1 })}
          />
        </View>
      )}

      {canSetRate && (
        <>
          <Text style={[sheet.label, { color: j.muted }]}>{copy.playbackSpeed}</Text>
          <Slider
            label={copy.playbackSpeed}
            value={prefs.rate}
            min={0.5}
            max={2}
            step={0.25}
            onChange={(rate) => choosePrefs({ rate })}
            format={copy.times}
          />
          <Chips label={copy.speed} options={RATES} value={prefs.rate} onChange={(rate) => choosePrefs({ rate })} />
        </>
      )}

      <Chips label={copy.repeatEachAyah} options={REPEAT_AYAH} value={prefs.repeatAyah} onChange={(repeatAyah) => choosePrefs({ repeatAyah })} />
      <Chips label={copy.repeatTheRange} options={REPEAT_RANGE} value={prefs.repeatRange} onChange={(repeatRange) => choosePrefs({ repeatRange })} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: action.disabled }}
        disabled={action.disabled}
        onPress={press}
        style={[sheet.button, { backgroundColor: j.buttonFill, opacity: action.disabled ? 0.5 : 1 }]}
      >
        <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{label}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  position: { fontFamily: 'Inter-Regular', fontSize: 14 },
  reciter: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16 },
  custom: { gap: 4 },
  stepper: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: 'Inter-Medium', fontSize: 24 },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 17, minWidth: 28, textAlign: 'center' },
});
