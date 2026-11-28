import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useDailyPortionHistory } from '../../api/family';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { openSignUp } from '../guest/GuestCards';
import { Drops } from '../river/WeekDrops';
import { heroColours } from './heroColours';
import { usePortionHero } from './usePortionHero';

const PASSAGE_ERROR = "Couldn't load today's passage.";
const WEEK = 7;

interface Props {
  learnerId: string;
  state: DailyPortionState | undefined;
  error: Error | null;
  onRetry: () => void;
  /** Reviews due. Today leaves this out: its review card is the one way in. */
  dueCount?: number;
}

/** A guest's hero: the same set-up card, and its button leads to an account, which is where a Daily Portion is kept. */
export function GuestPortionHero() {
  const j = useJariya();
  return (
    <Card testID="your-stream" style={styles.card}>
      <Text style={[styles.eyebrow, { color: j.soft }]}>{copy.todayPortion}</Text>
      <Text style={[styles.title, { color: j.ink }]}>{copy.noGoal}</Text>
      <ActionButton variant="filled" label={copy.setGoal} onPress={openSignUp} />
    </Card>
  );
}

/**
 * Today's portion, leading the Today screen: the amount, where it runs, its first ayah when that
 * is short, and the one button that opens it. Once the portion is read the hero goes quiet and
 * shows the week instead. What it says comes from `usePortionHero`, shared with the SwiftUI twin.
 */
export function PortionHero({ learnerId, state, error, onRetry, dueCount = 0 }: Props) {
  const j = useJariya();
  const view = usePortionHero(state);
  const history = useDailyPortionHistory(learnerId, WEEK).data ?? [];

  if (error) return <ErrorCard error={error} message={copy.errorToday} onRetry={onRetry} />;
  if (state?.portionError) return <ErrorCard error={new Error(PASSAGE_ERROR)} message={copy.errorToday} onRetry={onRetry} />;
  if (view.kind === 'loading') {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={150} />
      </View>
    );
  }

  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const setUp = () => {
    void haptics.select();
    router.push({ pathname: '/family/daily-goal', params: { id: learnerId } });
  };
  const review = dueCount > 0 ? <ActionButton variant="tinted" label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;

  if (view.kind === 'unset') {
    return (
      <Card testID="your-stream" style={styles.card}>
        <Text style={[styles.eyebrow, { color: j.soft }]}>{copy.todayPortion}</Text>
        <Text style={[styles.title, { color: j.ink }]}>{copy.noGoal}</Text>
        <ActionButton variant="filled" label={copy.setGoal} onPress={setUp} />
        {review ? <View style={styles.actions}>{review}</View> : null}
      </Card>
    );
  }

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    return (
      <Card testID="your-stream" style={styles.card}>
        <Text style={[styles.eyebrow, { color: j.soft }]}>{copy.todayPortion}</Text>
        <View style={styles.texts}>
          <Text style={[styles.title, { color: j.ink }]}>{copy.doneToday}</Text>
          <Text style={[styles.detail, { color: j.soft }]}>{view.read}</Text>
          {view.detail ? <Text style={[styles.detail, { color: j.soft }]}>{view.detail}</Text> : null}
        </View>
        {week.length > 0 || view.streak ? (
          <View style={styles.weekRow}>
            {week.length > 0 ? <Drops days={week} label={(done, open) => copy.weekDrops(done, week.length, open)} /> : null}
            {view.streak ? <Text style={[styles.streak, { color: j.ink }]}>{view.streak}</Text> : null}
          </View>
        ) : null}
        <View style={styles.actions}>
          <ActionButton variant="tinted" label={copy.keepReading} onPress={() => go(view.path)} />
          {review}
          <ActionButton variant="plain" label={copy.changePortion} onPress={setUp} />
        </View>
      </Card>
    );
  }

  const c = heroColours(j);
  const { done, goal, unit } = view;
  const ink = { color: c.ink };
  const quiet = (label: string, onPress: () => void, outlined: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, outlined && { borderWidth: 1, borderColor: c.ink }, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.quietLabel, ink]}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View testID="your-stream" style={styles.hero}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="portion-hero" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.stops[0]} />
            <Stop offset="1" stopColor={c.stops[1]} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#portion-hero)" />
      </Svg>
      <View style={styles.eyebrowRow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, styles.grow, ink]}>
          {copy.todayPortion}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, ink]}>
          {`${done}/${goal}`}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.amount, ink]}>
        {view.amount}
      </Text>
      {view.arabic ? (
        <Text accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, ink]}>
          {view.arabic}
        </Text>
      ) : null}
      <View style={styles.texts}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, ink]}>
          {view.title}
        </Text>
        {view.detail ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
            {view.detail}
          </Text>
        ) : null}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
        accessibilityValue={{ min: 0, max: goal, now: done }}
        style={[styles.progressTrack, { backgroundColor: withAlpha(c.ink, 0.25) }]}
      >
        <View style={[styles.progressFill, { width: `${(done / Math.max(goal, 1)) * 100}%`, backgroundColor: c.ink }]} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={view.action}
        onPress={() => go(view.path)}
        style={({ pressed }) => [styles.main, { backgroundColor: c.buttonFill }, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mainLabel, { color: c.buttonInk }]}>
          {view.action}
        </Text>
      </Pressable>
      <View style={styles.actions}>
        {dueCount > 0 ? quiet(copy.review(dueCount), () => go('/review'), true) : null}
        {quiet(copy.changePortion, setUp, false)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  hero: { marginHorizontal: 20, padding: 20, gap: 14, borderRadius: shape.cardRadius, overflow: 'hidden' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  grow: { flexShrink: 1 },
  eyebrow: { fontFamily: 'Inter-Medium', fontSize: 13 },
  count: { fontFamily: 'Inter-Medium', fontSize: 13, fontVariant: ['tabular-nums'] },
  amount: { fontFamily: typeTokens.display, fontSize: 34, lineHeight: 40 },
  // Amiri Quran carries tall marks above and below the line: the generous line height keeps them clear of the lines around.
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 60, textAlign: 'center', writingDirection: 'rtl', paddingVertical: 2 },
  texts: { gap: 3 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3 },
  progressFill: { height: '100%', borderRadius: 3 },
  main: { minHeight: 50, borderRadius: 25, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  mainLabel: { fontFamily: 'Inter-SemiBold', fontSize: 17, textAlign: 'center' },
  quiet: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  quietLabel: { fontFamily: 'Inter-SemiBold', fontSize: 15, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  weekRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  streak: { fontFamily: 'Inter-Medium', fontSize: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
