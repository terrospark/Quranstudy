import { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useActiveLearnerId, useReciters } from '../../api/queries';
import { chapterAyahs, usePlayer, type PlayRange } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayback, type PlaybackPrefs } from '../../state/playback';
import { usePlayRange } from '../../state/playRange';
import { Chips } from '../../ui/Chips';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';

const RANGES: { value: PlayRange; label: string }[] = [
  { value: 'ayah', label: copy.playThisAyah },
  { value: 'from', label: copy.playFromAyah },
  { value: 'surah', label: copy.playWholeSurah },
];
const times = <T extends number>(values: T[]) => values.map((value) => ({ value, label: copy.times(value) }));
const REPEAT_AYAH = times<PlaybackPrefs['repeatAyah']>([1, 2, 3, 5]);
const REPEAT_RANGE = times<PlaybackPrefs['repeatRange']>([1, 2, 3]);
const RATES = times<PlaybackPrefs['rate']>([0.75, 1, 1.25, 1.5]);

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

/**
 * While this reader's chapter plays, starts it again at the current ayah so a new range or
 * repeat applies at once. While it is paused (or has ended), re-scopes it around the current
 * ayah without playing, so the next Play follows the new choice. Speed needs no restart: the
 * player applies it live.
 */
function restart(range: PlayRange) {
  const player = usePlayer.getState();
  const list = chapterAyahs();
  if (player.chapter === null || list.length === 0) return;
  if (player.chapter !== usePlayRange.getState().chapter) return;
  if (!player.playing && !player.loading) {
    player.setRange(range);
    return;
  }
  if (player.verseKey === null) return;
  void player.playChapter(player.chapter, list, player.verseKey, { range });
}

export function ReaderSettingsSheet() {
  const j = useJariya();
  const { fontScale, showTranslation, reciterId, setFontScale, setShowTranslation, setReciter } = useReaderSettings();
  const reciters = useReciters();
  const learnerId = useActiveLearnerId();
  const prefs = usePlayback((s) => s.prefsFor(learnerId));
  const canSetRate = usePlayer((s) => s.canSetRate);
  // Session only (not persisted): the choice sticks for the next Play of this chapter.
  const chosen = usePlayRange((s) => s.range);
  const [initial] = useState<PlayRange>(currentRange);
  const range = chosen ?? initial;

  const chooseRange = (next: PlayRange) => {
    // Without a reader's chapter the choice could never apply; leave it.
    if (usePlayRange.getState().chapter === null) return;
    usePlayRange.getState().choose(next);
    restart(next);
  };
  const choosePrefs = (partial: Partial<PlaybackPrefs>) => {
    if (!learnerId) return;
    usePlayback.getState().setPrefs(learnerId, partial);
    if (partial.repeatAyah !== undefined || partial.repeatRange !== undefined) restart(range);
  };

  const chooseReciter = (id: number) => {
    if (id === reciterId) return;
    void haptics.select();
    // The loaded ayahs belong to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id);
  };

  const stepButton = (label: string, glyph: string, next: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => setFontScale(next)}
      style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: j.outline, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <Text maxFontSizeMultiplier={1.3} style={[sheet.buttonText, { color: j.ink }]}>{glyph}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text style={[sheet.label, { color: j.muted }]}>Text size</Text>
      <View style={sheet.row}>
        {stepButton('Smaller text', 'A−', fontScale - FONT_SCALE_STEP, fontScale <= FONT_SCALE_MIN)}
        <Text style={[sheet.rowText, { color: j.ink, textAlign: 'center' }]}>{`${Math.round(fontScale * 100)}%`}</Text>
        {stepButton('Larger text', 'A+', fontScale + FONT_SCALE_STEP, fontScale >= FONT_SCALE_MAX)}
      </View>
      <View style={sheet.row}>
        <Text style={[sheet.rowText, { color: j.ink }]}>Show translation</Text>
        <Switch
          accessibilityLabel="Show translation"
          value={showTranslation}
          onValueChange={setShowTranslation}
          trackColor={{ true: j.accent, false: j.ringTrack }}
        />
      </View>
      <Chips label={copy.playRange} options={RANGES} value={range} onChange={chooseRange} />
      <Chips
        label={copy.repeatEachAyah}
        options={REPEAT_AYAH}
        value={prefs.repeatAyah}
        onChange={(repeatAyah) => choosePrefs({ repeatAyah })}
      />
      <Chips
        label={copy.repeatTheRange}
        options={REPEAT_RANGE}
        value={prefs.repeatRange}
        onChange={(repeatRange) => choosePrefs({ repeatRange })}
      />
      {canSetRate && (
        <Chips label={copy.speed} options={RATES} value={prefs.rate} onChange={(rate) => choosePrefs({ rate })} />
      )}
      <Text style={[sheet.label, { color: j.muted }]}>Reciter</Text>
      {reciters.error ? (
        <ErrorCard error={reciters.error} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={44} />
      ) : (
        <View accessibilityRole="radiogroup">
          {reciters.data.map((r) => {
            const selected = r.id === reciterId;
            return (
              <Pressable
                key={r.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => chooseReciter(r.id)}
                style={sheet.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[sheet.rowText, { color: j.ink }]}>{r.name}</Text>
                  {r.style && <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.muted }}>{r.style}</Text>}
                </View>
                {selected && <Icon name="check" color={j.accent} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}
