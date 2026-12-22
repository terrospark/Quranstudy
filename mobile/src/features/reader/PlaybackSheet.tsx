import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { router } from '../../navigation/router';
import { copy } from '../../copy';
import { readerWords } from './text/readerWords';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { Chips } from '../../ui/Chips';
import { Icon } from '../../ui/icons';
import { Slider } from '../../ui/native/Slider';
import { usePlayRange } from '../../state/playRange';
import { SurahDownloadRow } from './downloads/SurahDownloadRow';
import { useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';
import {
  AUTO_ADVANCE,
  RANGES,
  RATES,
  REPEAT_AYAH,
  REPEAT_RANGE,
  SLEEP_TIMER_OPTIONS,
  TRANSLATION_AUDIO,
  usePlaybackSheet,
} from './usePlaybackSheet';
import { MAX_FONT_SCALE } from '../../theme/type';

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
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.decreaseItem(lower)} accessibilityState={{ disabled: value <= min }} onPress={() => step(-1)} style={styles.step}>
        <Text style={[styles.glyph, { color: j.ink }]}>−</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.ink }]}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={copy.increaseItem(lower)} accessibilityState={{ disabled: value >= max }} onPress={() => step(1)} style={styles.step}>
        <Text style={[styles.glyph, { color: j.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

export function PlaybackSheet() {
  const j = useJariya();
  const {
    positionLine,
    surahName,
    reciterName,
    range,
    chooseRange,
    count,
    bounds,
    setFrom,
    setTo,
    canSetRate,
    prefs,
    choosePrefs,
    sleepTimer,
    sleepRemaining,
    setSleepTimer,
    primaryLabel: label,
    primaryDisabled,
    press,
  } = usePlaybackSheet();
  const readerChapter = usePlayRange((s) => s.chapter);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const downloadRef = { id: reciterId, kind: reciterKind, source: reciterSource };

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
        {copy.listen}
      </Text>
      {surahName && <Text style={[sheet.subtitle, { color: j.soft }]}>{copy.listenSubtitle(surahName)}</Text>}
      {positionLine && (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.position, { color: j.soft }]}>
          {positionLine}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${copy.reciter}, ${reciterName}`}
        onPress={() => router.push('/reader/reciter')}
        style={[sheet.row, styles.reciter, { borderColor: j.outline }]}
      >
        <Text style={[sheet.rowText, { color: j.muted, flex: 0 }]}>{copy.reciter}</Text>
        <Text numberOfLines={2} style={[sheet.rowText, { color: j.ink, textAlign: 'right', flexShrink: 1 }]}>{reciterName}</Text>
        <Icon name="chevron" color={j.soft} size={18} />
      </Pressable>
      {readerChapter !== null ? <SurahDownloadRow reciter={downloadRef} chapter={readerChapter} /> : null}

      <Chips label={copy.playRange} options={RANGES} value={range} onChange={chooseRange} />
      {range === 'custom' && count > 0 && (
        <View style={styles.custom}>
          <Stepper
            label={copy.fromAyah}
            value={bounds.first + 1}
            min={1}
            max={bounds.last + 1}
            onChange={setFrom}
          />
          <Stepper
            label={copy.toAyah}
            value={bounds.last + 1}
            min={bounds.first + 1}
            max={count}
            onChange={setTo}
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

      <Chips
        label={copy.translationAudio}
        options={TRANSLATION_AUDIO}
        value={prefs.translationAudio ? 'on' : 'off'}
        onChange={(v) => choosePrefs({ translationAudio: v === 'on' })}
      />

      <Chips
        label={copy.autoAdvanceSurah}
        options={AUTO_ADVANCE}
        value={prefs.autoAdvance ? 'on' : 'off'}
        onChange={(v) => choosePrefs({ autoAdvance: v === 'on' })}
      />

      <Chips
        label={copy.sleepTimer}
        options={SLEEP_TIMER_OPTIONS}
        value={sleepTimer}
        onChange={setSleepTimer}
      />
      {sleepRemaining !== null && (
        <Text testID="sleep-timer-countdown" style={[styles.creditText, { color: j.accent }]}>
          {readerWords('pausingIn', { n: sleepRemaining })}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: primaryDisabled }}
        disabled={primaryDisabled}
        onPress={press}
        style={[sheet.button, { backgroundColor: j.buttonFill, opacity: primaryDisabled ? 0.5 : 1 }]}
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
  creditText: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 17 },
  stepper: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: 'Inter-Medium', fontSize: 24 },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 17, minWidth: 28, textAlign: 'center' },
});
