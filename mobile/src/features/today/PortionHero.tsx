import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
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
import { Icon } from '../../ui/icons';
import { ShimmerList } from '../../ui/Shimmer';
import { openSignUp } from '../guest/GuestCards';
import { HeroBackdrop } from './HeroBackdrop';
import { heroColours } from './heroColours';
import { usePortionHero } from './usePortionHero';
import { WeekCircles } from './WeekCircles';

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

  const c = heroColours(j);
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
  const main = (label: string, path: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => go(path)}
      style={({ pressed }) => [styles.main, { backgroundColor: c.buttonFill }, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mainLabel, { color: c.buttonInk }]}>
        {label}
      </Text>
    </Pressable>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <View style={styles.actions}>{quiet(copy.review(dueCount), () => go('/review'), true)}</View> : null;

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    return (
      <View testID="your-stream" style={[styles.hero, { backgroundColor: c.fill }]}>
        <HeroBackdrop ink={c.ink} metal={j.gold} />
        <View style={styles.eyebrowRow}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, styles.grow, ink]}>
            {copy.todayPortion}
          </Text>
          <View testID="done-pill" style={[styles.pill, { backgroundColor: c.pillFill }]}>
            <Icon name="check" color={c.pillInk} size={14} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillLabel, { color: c.pillInk }]}>
              {copy.doneToday}
            </Text>
          </View>
        </View>
        <View style={styles.texts}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.read, ink]}>
            {view.read}
          </Text>
          {view.streak ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
              {view.streak}
            </Text>
          ) : null}
          {view.detail ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
              {view.detail}
            </Text>
          ) : null}
        </View>
        {week.length > 0 ? (
          <WeekCircles days={week} ink={c.ink} fill={c.fill} label={(n, open) => copy.weekDrops(n, week.length, open)} />
        ) : null}
        {main(copy.keepReading, view.path)}
        {actions}
      </View>
    );
  }

  const { done, goal, unit } = view;
  return (
    <View testID="your-stream" style={[styles.hero, { backgroundColor: c.fill }]}>
        <HeroBackdrop ink={c.ink} metal={j.gold} />
      <View style={styles.eyebrowRow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, styles.grow, ink]}>
          {copy.todayPortion}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, ink]}>
          {done > 0 ? `${done}/${view.amount}` : view.amount}
        </Text>
      </View>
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
      {done > 0 ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
          accessibilityValue={{ min: 0, max: goal, now: done }}
          style={[styles.progressTrack, { backgroundColor: withAlpha(c.ink, 0.25) }]}
        >
          <View style={[styles.progressFill, { width: `${(done / Math.max(goal, 1)) * 100}%`, backgroundColor: c.ink }]} />
        </View>
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`}
          accessibilityValue={{ min: 0, max: goal, now: done }}
        />
      )}
      {main(view.action, view.path)}
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  hero: { marginHorizontal: 20, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 20, gap: 16, borderRadius: 28, overflow: 'hidden' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  grow: { flexShrink: 1 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 14, opacity: 0.9 },
  count: { fontFamily: 'Inter-Regular', fontSize: 14, opacity: 0.9, fontVariant: ['tabular-nums'] },
  // Amiri Quran carries tall marks above and below the line: the generous line height keeps them clear of the lines around.
  arabic: { fontFamily: 'AmiriQuran', fontSize: 30, lineHeight: 68, textAlign: 'center', writingDirection: 'rtl' },
  texts: { gap: 2 },
  title: { fontFamily: typeTokens.display, fontSize: 22, lineHeight: 27 },
  read: { fontFamily: typeTokens.display, fontSize: 24, lineHeight: 29 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, opacity: 0.9 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3 },
  progressFill: { height: '100%', borderRadius: 3 },
  main: { minHeight: 52, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  mainLabel: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
  quiet: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  quietLabel: { fontFamily: 'Inter-SemiBold', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  pill: { minHeight: 30, borderRadius: 15, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
