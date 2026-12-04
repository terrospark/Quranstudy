import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { Segmented } from '../../ui/Segmented';
import { MAX_PASSAGE_AYAT, type PassageRange } from '../recite/recitePassage';
import type { HideUnit } from './hifzTest';
import type { RevealMode } from './HifzTestSession';
import { TIMER_STEPS_MS } from './useRevealTimer';

export type QuizChoice = 'none' | 'nextAyah' | 'fillBlank';

export interface TestChoice {
  range: PassageRange;
  unit: HideUnit;
  reveal: RevealMode;
  timerMs: number;
  quiz: QuizChoice;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const j = useJariya();
  const step = (d: 1 | -1) => {
    const next = clamp(value + d, min, max);
    if (next !== value) {
      void haptics.select();
      onChange(next);
    }
  };
  return (
    <View style={styles.stepper}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperLabel, { color: j.ink }]}>
        {label}
      </Text>
      <View style={styles.stepperControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.decreaseAmount}, ${label}`}
          accessibilityState={{ disabled: value <= min }}
          onPress={() => step(-1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.glyph, { color: value <= min ? j.muted : j.ink }]}>−</Text>
        </Pressable>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperValue, { color: j.ink }]}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.increaseAmount}, ${label}`}
          accessibilityState={{ disabled: value >= max }}
          onPress={() => step(1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.glyph, { color: value >= max ? j.muted : j.ink }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * What to test and how: the ayat (within the surah, at most ten), one word or one ayah at a time,
 * and how the next one is revealed. Reciting is offered only when the phone is ready for it.
 */
export function TestSetup({ initial, reciteReady, onBegin }: { initial: TestChoice; reciteReady: boolean; onBegin: (c: TestChoice) => void }) {
  const j = useJariya();
  const chapters = useChapters();
  const chapter = initial.range.chapter;
  const info = chapters.data?.find((c) => c.id === chapter);
  const surahName = info?.nameSimple ?? copy.surahNumber(chapter);
  // Until the surah list arrives, stay within what was asked for.
  const count = info?.versesCount ?? Math.max(initial.range.to, initial.range.from);

  const [rawFrom, setFrom] = useState(initial.range.from);
  const [rawTo, setTo] = useState(initial.range.to);
  const [unit, setUnit] = useState<HideUnit>(initial.unit);
  const [rawReveal, setReveal] = useState<RevealMode>(initial.reveal);
  const [rawTimerMs, setTimerMs] = useState(initial.timerMs);
  const [quiz, setQuiz] = useState<QuizChoice>(initial.quiz);

  // Derived, so a surah list that arrives late or a pressed stepper can never leave a bad range.
  const from = clamp(rawFrom, 1, count);
  const to = clamp(rawTo, from, Math.min(count, from + MAX_PASSAGE_AYAT - 1));
  const reveal: RevealMode = rawReveal === 'recite' && !reciteReady ? 'tap' : rawReveal;
  const steps = TIMER_STEPS_MS[unit];
  const timerMs = (steps as readonly number[]).includes(rawTimerMs) ? rawTimerMs : steps[1];

  const revealOptions: { value: RevealMode; label: string }[] = [
    { value: 'tap', label: copy.hifzTestRevealTap },
    { value: 'timer', label: copy.hifzTestRevealTimer },
    ...(reciteReady ? [{ value: 'recite' as const, label: copy.hifzTestRevealRecite }] : []),
  ];

  return (
    <View style={styles.stack}>
      <Card style={styles.card}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.range, { color: j.ink }]}>
          {copy.hifzTestRange(surahName, from, to)}
        </Text>
        <Stepper label={copy.hifzTestFrom} value={from} min={1} max={count} onChange={setFrom} />
        <Stepper label={copy.hifzTestTo} value={to} min={from} max={Math.min(count, from + MAX_PASSAGE_AYAT - 1)} onChange={setTo} />
      </Card>
      <Segmented
        label={copy.hifzQuizKind}
        options={[
          { value: 'none', label: copy.hifzQuizNone },
          { value: 'nextAyah', label: copy.hifzQuizChoiceNextAyah },
          { value: 'fillBlank', label: copy.hifzQuizChoiceFillBlank },
        ]}
        value={quiz}
        onChange={setQuiz}
      />
      {quiz === 'none' ? (
        <>
          <Segmented
            label={copy.hifzTestUnitLabel}
            hideLabel
            options={[
              { value: 'word', label: copy.hifzTestHideWords },
              { value: 'ayah', label: copy.hifzTestHideAyat },
            ]}
            value={unit}
            onChange={(next) => {
              setUnit(next);
              setTimerMs(TIMER_STEPS_MS[next][1]);
            }}
          />
          <Segmented label={copy.hifzTestRevealLabel} hideLabel options={revealOptions} value={reveal} onChange={setReveal} />
          {reveal === 'timer' ? (
            <Segmented
              label={copy.hifzTestSpeed}
              options={steps.map((ms) => ({ value: String(ms), label: copy.hifzTestSeconds(ms / 1000) }))}
              value={String(timerMs)}
              onChange={(v) => setTimerMs(Number(v))}
            />
          ) : null}
        </>
      ) : null}
      <ActionButton
        label={copy.hifzTestBegin}
        variant="filled"
        onPress={() => onBegin({ range: { chapter, from, to }, unit, reveal, timerMs, quiz })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  card: { padding: 16, gap: 8 },
  range: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  stepperLabel: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 22 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepperButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: 'Inter-Medium', fontSize: 24, lineHeight: 28 },
  stepperValue: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, minWidth: 32, textAlign: 'center' },
});
