import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useReciteChoice, type AmountUnit } from './reciteChoice';
import { MAX_CHOSEN_AYAT, MAX_CHOSEN_PAGES, type ChosenRange, type PassageRange } from './recitePassage';

const REPEAT_MS = 110;

export interface AmountTones {
  ink: string;
  soft: string;
  gold: string;
  outline: string;
}

/**
 * How much to recite: Jariya's suggestion, or the learner's own number of ayat or printed pages. Ayat count from
 * where the suggestion starts; pages are whole, so they start at the surah's first ayah on that page. Both stop
 * at the end of the surah.
 */
export function ReciteAmountPicker({ range, chosen, tones }: { range: PassageRange; chosen: ChosenRange | null; tones: AmountTones }) {
  const amount = useReciteChoice((s) => s.amount);
  const setAmount = useReciteChoice((s) => s.setAmount);
  const unit = amount?.unit ?? null;

  const pick = (next: AmountUnit | null) => {
    if (next === unit) return;
    void haptics.select();
    if (next === null) setAmount(null);
    else setAmount({ unit: next, count: next === 'pages' ? 1 : Math.min(MAX_CHOSEN_AYAT, range.to - range.from + 1) });
  };
  const step = (by: number) => {
    if (!amount || !chosen) return;
    const count = Math.max(1, Math.min(chosen.max, chosen.count + by));
    if (count === chosen.count) return;
    void haptics.select();
    setAmount({ ...amount, count });
  };

  const options: { value: AmountUnit | null; label: string }[] = [
    { value: null, label: copy.reciteAmountSuggested },
    { value: 'ayat', label: copy.unitAyat },
    { value: 'pages', label: copy.unitPages },
  ];
  const cap = unit === 'pages' ? MAX_CHOSEN_PAGES : MAX_CHOSEN_AYAT;
  const endsSurah = !!chosen && chosen.count === chosen.max && chosen.max < cap;
  const countText = !chosen ? '' : unit === 'pages' ? copy.reciteAmountPages(chosen.count) : copy.reciteSurahAyat(chosen.count);

  return (
    <View style={styles.root}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: tones.soft }]}>
        {copy.reciteHowMuch}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.reciteHowMuch} style={styles.options}>
        {options.map((o) => {
          const on = o.value === unit;
          return (
            <Pressable
              key={o.value ?? 'suggested'}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: on }}
              onPress={() => pick(o.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  borderColor: on ? tones.gold : tones.outline,
                  backgroundColor: on ? withAlpha(tones.gold, 0.16) : 'transparent',
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              testID={`recite-amount-${o.value ?? 'suggested'}`}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: tones.ink }]}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {chosen ? (
        <View style={styles.stepper}>
          <StepButton sign="−" label={copy.decreaseAmount} disabled={chosen.count <= 1} onStep={() => step(-1)} tones={tones} testID="recite-amount-less" />
          <View style={styles.count}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} accessibilityLiveRegion="polite" style={[styles.countText, { color: tones.ink }]} testID="recite-amount-count">
              {countText}
            </Text>
            {endsSurah ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: tones.soft }]}>
                {copy.reciteEndsSurah}
              </Text>
            ) : null}
          </View>
          <StepButton sign="+" label={copy.increaseAmount} disabled={chosen.count >= chosen.max} onStep={() => step(1)} tones={tones} testID="recite-amount-more" />
        </View>
      ) : null}
    </View>
  );
}

/** One press, one step; held down, it keeps stepping until let go or the end is reached. */
function StepButton({ sign, label, disabled, onStep, tones, testID }: {
  sign: string;
  label: string;
  disabled: boolean;
  onStep: () => void;
  tones: AmountTones;
  testID: string;
}) {
  // The timer outlives the render it started in, so it always calls the newest step.
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  // A disabled button is never told the finger lifted.
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onStep}
      onLongPress={() => {
        stop();
        timer.current = setInterval(() => latest.current(), REPEAT_MS);
      }}
      onPressOut={stop}
      style={({ pressed }) => [styles.step, { borderColor: tones.outline, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}
      testID={testID}
    >
      <Text maxFontSizeMultiplier={1.2} style={[styles.sign, { color: tones.ink }]}>
        {sign}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: 14, gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexGrow: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  optionText: { fontSize: 14, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  count: { flex: 1, alignItems: 'center' },
  countText: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  note: { fontSize: 13, textAlign: 'center' },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: 22, lineHeight: 26, fontWeight: '500' },
});
