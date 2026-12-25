import { router } from '../../navigation/router';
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
import { openSignUp } from '../guest/GuestCards';
import { HERO_RADIUS, HeroBackdrop } from './HeroBackdrop';
import { runHeroGo, type HeroGo } from './heroGo';
import { heroColours } from './heroColours';
import { PortionRing, RING_SIZE } from './PortionRing';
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
 * Today's portion on the Today screen, kept to about one row so the adhkar card below it is on
 * screen too: the amount, where it runs, and one round button with the day's progress as its ring.
 * Once the portion is read it shows the week as well. What it says comes from `usePortionHero`, shared with the SwiftUI twin.
 */
export function PortionHero({ learnerId, state, error, onRetry, dueCount = 0 }: Props) {
  const j = useJariya();
  const view = usePortionHero(state);
  const history = useDailyPortionHistory(learnerId, WEEK).data ?? [];

  if (error) return <ErrorCard error={error} message={copy.errorToday} onRetry={onRetry} />;
  if (state?.portionError) return <ErrorCard error={new Error(PASSAGE_ERROR)} message={copy.errorToday} onRetry={onRetry} />;
  // Today never shows a loading state: the hero waits off screen until the portion is on the phone.
  if (view.kind === 'hidden') return null;

  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const setUp = () => {
    void haptics.select();
    router.push({ pathname: '/portion', params: { id: learnerId } });
  };
  const run = (g: HeroGo) => {
    void haptics.select();
    runHeroGo(g, state);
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
  /** The words, then the ring button. The words take a tap too, but a screen reader gets one button. */
  const lead = (words: React.ReactNode, value: number, label: string, to: HeroGo) => (
    <View style={styles.lead}>
      <Pressable accessible={false} focusable={false} onPress={() => run(to)} style={({ pressed }) => [styles.texts, pressed && styles.pressed]}>
        {words}
        <Text accessible={false} importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.action, ink]}>
          {label}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => run(to)} style={({ pressed }) => [styles.ring, pressed && styles.pressed]}>
        <PortionRing value={value} colours={c} />
      </Pressable>
    </View>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <View style={styles.actions}>{quiet(copy.review(dueCount), () => go('/review'), true)}</View> : null;

  const card = (children: React.ReactNode) => (
    <View testID="your-stream" style={[styles.hero, { backgroundColor: c.fill }]}>
      <HeroBackdrop fill={c.fill} ink={c.ink} metal={j.gold} rim={HERO_RADIUS} />
      {children}
      {actions}
    </View>
  );

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    const more = [view.by, view.streak, view.detail].filter(Boolean).join(' · ');
    return card(
      <>
        {lead(
          <>
            <View testID="done-pill" style={[styles.pill, { backgroundColor: c.pillFill }]}>
              <Icon name="check" color={c.pillInk} size={14} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillLabel, { color: c.pillInk }]}>
                {copy.doneToday}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, ink]}>
              {view.read}
            </Text>
            {more ? (
              <Text testID="done-more" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
                {more}
              </Text>
            ) : null}
          </>,
          1,
          view.action,
          view.go,
        )}
        {week.length > 0 ? (
          <WeekCircles days={week} ink={c.ink} fill={c.fill} label={(n, open) => copy.weekDrops(n, week.length, open)} />
        ) : null}
      </>,
    );
  }

  if (view.kind === 'either') {
    return card(
      <>
        {lead(
          <>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, ink]}>
              {copy.todayPortion}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.summary, ink]}>
              {view.summary}
            </Text>
          </>,
          Math.max(0, ...view.rows.map((r) => r.fraction)),
          view.action,
          view.go,
        )}
        <View style={styles.rows}>
          {view.rows.map((r) => (
            <View
              key={r.way}
              testID={`hero-row-${r.way}`}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${r.label}: ${r.progress}`}
              accessibilityValue={{ min: 0, max: 100, now: Math.round(r.fraction * 100) }}
              style={styles.row}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
                {r.progress}
              </Text>
              <View style={[styles.progressTrack, { backgroundColor: withAlpha(c.ink, 0.25) }]}>
                <View style={[styles.progressFill, { width: `${r.fraction * 100}%`, backgroundColor: c.ink }]} />
              </View>
            </View>
          ))}
        </View>
        {view.chooser ? <View style={styles.actions}>{quiet(copy.portionChooseHow, () => run({ kind: 'choose' }), false)}</View> : null}
      </>,
    );
  }

  const { done, goal } = view;
  return card(
    lead(
      <>
        <View style={styles.eyebrowRow}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, ink]}>
            {copy.todayPortion}
          </Text>
          <Text
            accessibilityRole="progressbar"
            accessibilityLabel={view.progressLabel}
            accessibilityValue={{ min: 0, max: goal, now: done }}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.count, ink]}
          >
            {done > 0 ? `${done}/${view.amount}` : view.amount}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, ink]}>
          {view.title}
        </Text>
        {view.detail ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, ink]}>
            {view.detail}
          </Text>
        ) : null}
      </>,
      done / Math.max(goal, 1),
      view.action,
      view.go,
    ),
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, gap: 10 },
  hero: { marginHorizontal: 20, paddingHorizontal: 18, paddingVertical: 14, gap: 10, borderRadius: HERO_RADIUS, overflow: 'hidden' },
  lead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  ring: { borderRadius: RING_SIZE / 2 },
  eyebrowRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  count: { fontFamily: 'Inter-Regular', fontSize: 13, fontVariant: ['tabular-nums'] },
  title: { fontFamily: typeTokens.display, fontSize: 20, lineHeight: 25 },
  summary: { fontFamily: typeTokens.display, fontSize: 18, lineHeight: 23 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  action: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20 },
  progressTrack: { height: 6, width: '100%', overflow: 'hidden', borderRadius: 3 },
  progressFill: { height: '100%', borderRadius: 3 },
  quiet: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  quietLabel: { fontFamily: 'Inter-SemiBold', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  pill: { alignSelf: 'flex-start', minHeight: 26, borderRadius: 13, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  rows: { flexDirection: 'row', gap: 14 },
  row: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
