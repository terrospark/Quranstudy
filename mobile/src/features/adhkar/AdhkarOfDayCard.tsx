import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Switch, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useA11y } from '../../ui/a11y';
import type { PrayerName } from '../prayer/times';
import { EightPointStar } from './AdhkarCard';
import { adhkarOfDaySample, type AdhkarOfDayKind } from './adhkarOfDay';

/** How long each sample stays before the next. */
export const SAMPLE_MS = 3200;
const FADE_MS = 260;

/** The samples the card turns through: one of each kind the day can pick. */
export const SAMPLES: readonly { kind: AdhkarOfDayKind; prayer: PrayerName | null; dua: number }[] = [
  { kind: 'morning', prayer: null, dua: 0 },
  { kind: 'afterSalah', prayer: 'Fajr', dua: 0.7 },
  { kind: 'evening', prayer: null, dua: 0 },
  { kind: 'sleep', prayer: null, dua: 0.2 },
];

const kindLabel = (kind: AdhkarOfDayKind) =>
  kind === 'morning' ? copy.adhkarOfDay.kindMorning
    : kind === 'evening' ? copy.adhkarOfDay.kindEvening
      : kind === 'afterSalah' ? copy.adhkarOfDay.kindAfter
        : copy.adhkarOfDay.kindSleep;

interface Props {
  on: boolean;
  onChange: (on: boolean) => void;
  /** Settings: no lead line, smaller preview. */
  compact?: boolean;
  /** Without the switch: the one-time question shows the card with its own buttons. */
  showSwitch?: boolean;
  disabled?: boolean;
}

/**
 * Adhkar of the day, as a choice: the switch, and a notification as the phone would show it, turning
 * through a morning, an after-Fajr, an evening and a before-sleep sample so the person sees what they
 * would get. Dim while off; on, it lights in gold and the star makes an eighth of a turn.
 */
export function AdhkarOfDayCard({ on, onChange, compact = false, showSwitch = true, disabled = false }: Props) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const language = useLanguageCode();
  const [index, setIndex] = useState(0);
  // Animated values made once, with their derived styles (the repo's pattern, see BeadCounter).
  const [anim] = useState(() => {
    const turn = new Animated.Value(on ? 1 : 0);
    const lit = new Animated.Value(on ? 1 : 0);
    return {
      fade: new Animated.Value(1),
      turn,
      lit,
      rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }),
      dim: lit.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
    };
  });
  const { fade, turn, lit, rotate, dim } = anim;

  // Turns to the next sample; with reduced motion it stays still and is changed by tapping a dot.
  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
        setIndex((i) => (i + 1) % SAMPLES.length);
        Animated.timing(fade, { toValue: 1, duration: FADE_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
      });
    }, SAMPLE_MS);
    return () => clearInterval(timer);
  }, [reduceMotion, fade]);

  useEffect(() => {
    const to = on ? 1 : 0;
    if (reduceMotion) {
      turn.setValue(to);
      lit.setValue(to);
      return;
    }
    Animated.parallel([
      Animated.timing(turn, { toValue: to, duration: 520, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.timing(lit, { toValue: to, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [on, reduceMotion, turn, lit]);

  const sample = SAMPLES[index]!;
  const { title, body } = adhkarOfDaySample(sample.kind, sample.prayer, language, sample.dua);
  const arabic = language === 'ar';
  const set = (v: boolean) => {
    if (v) void haptics.tick();
    onChange(v);
  };

  return (
    <View testID="adhkar-of-day-card" style={[styles.card, { backgroundColor: j.card, borderColor: on ? j.gold : j.cardBorder }]}>
      <View style={styles.head}>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <EightPointStar size={compact ? 22 : 26} />
        </Animated.View>
        <View style={styles.headText}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>{copy.adhkarOfDay.name}</Text>
          {compact ? null : <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.muted }]}>{copy.adhkarOfDay.note}</Text>}
        </View>
        {showSwitch ? (
          <Switch
            testID="adhkar-of-day-switch"
            accessibilityLabel={copy.adhkarOfDay.name}
            accessibilityHint={copy.adhkarOfDay.note}
            value={on}
            disabled={disabled}
            onValueChange={set}
            trackColor={{ true: j.gold }}
          />
        ) : null}
      </View>

      <Animated.View
        testID="adhkar-of-day-preview"
        accessible
        accessibilityLabel={copy.adhkarOfDay.previewLabel(title, body)}
        style={[styles.preview, { backgroundColor: on ? j.goldFaint : j.bg, borderColor: j.cardBorder, opacity: dim }]}
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.previewGlow, { borderColor: j.gold, opacity: lit }]} />
        <Animated.View style={{ opacity: fade, gap: 4 }}>
          <View style={styles.previewTop}>
            <View style={[styles.appIcon, { backgroundColor: j.accent }]}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.appIconText, { color: j.buttonInk }]}>J</Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.appName, { color: j.muted }]}>{copy.adhkarOfDay.appName.toUpperCase()}</Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.now, { color: j.muted }]}>{copy.adhkarOfDay.now}</Text>
          </View>
          <Text testID="adhkar-of-day-preview-title" numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>{title}</Text>
          <Text
            testID="adhkar-of-day-preview-body"
            numberOfLines={compact ? 2 : 3}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            {...(arabic ? { accessibilityLanguage: 'ar' } : null)}
            style={[styles.body, arabic && styles.bodyArabic, { color: j.ink }]}
          >
            {body}
          </Text>
        </Animated.View>
      </Animated.View>

      <View style={styles.dots} accessibilityRole="tablist">
        {SAMPLES.map((s, i) => (
          <Pressable
            key={s.kind}
            testID={`adhkar-of-day-dot-${s.kind}`}
            accessibilityRole="tab"
            accessibilityLabel={kindLabel(s.kind)}
            accessibilityState={{ selected: i === index }}
            hitSlop={10}
            onPress={() => {
              void haptics.select();
              fade.setValue(1);
              setIndex(i);
            }}
            style={styles.dotHit}
          >
            <View style={[styles.dot, { backgroundColor: i === index ? (on ? j.gold : j.accent) : j.cardBorder }, i === index && styles.dotOn]} />
          </Pressable>
        ))}
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.kind, { color: j.muted }]}>{kindLabel(sample.kind)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1, gap: 2 },
  name: { fontFamily: font.uiSemiBold, fontSize: 16 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  preview: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12, overflow: 'hidden' },
  previewGlow: { borderRadius: 18, borderWidth: 1.5 },
  previewTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  appIcon: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  appIconText: { fontFamily: font.uiSemiBold, fontSize: 11 },
  appName: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 11, letterSpacing: 0.6 },
  now: { fontFamily: font.ui, fontSize: 12 },
  title: { fontFamily: font.uiSemiBold, fontSize: 15 },
  body: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  bodyArabic: { fontSize: 16, lineHeight: 26, textAlign: 'right', writingDirection: 'rtl' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  dotHit: { width: 18, height: 24, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 14 },
  kind: { marginStart: 6, fontFamily: font.ui, fontSize: 12 },
});
