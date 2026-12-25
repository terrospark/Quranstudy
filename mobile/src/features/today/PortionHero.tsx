import { router } from '../../navigation/router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDailyPortionHistory } from '../../api/family';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Icon } from '../../ui/icons';
import { openSignUp } from '../guest/GuestCards';
import { lacquerShadow, useLacquer } from '../adhkar/Lacquer';
import { HERO_RADIUS } from './HeroBackdrop';
import { runHeroGo, type HeroGo } from './heroGo';
import { LEAF_MARGIN, LEAF_MIN_HEIGHT, PortionLeaf, PortionStar, STAR_CENTRE_Y, STAR_INSET, STAR_SIZE, pageColours } from './PortionLeaf';
import { usePortionHero } from './usePortionHero';
import { WeekCircles } from './WeekCircles';

const PASSAGE_ERROR = "Couldn't load today's passage.";
const WEEK = 7;
const PAD_Y = 14;

interface Props {
  learnerId: string;
  state: DailyPortionState | undefined;
  error: Error | null;
  onRetry: () => void;
  /** Reviews due. Today leaves this out: its review card is the one way in. */
  dueCount?: number;
}

/** The page the card is written on. `value` is how much of the portion is read, or null when none is set. */
function Leaf({ value, children }: { value: number | null; children: ReactNode }) {
  const l = useLacquer();
  return (
    <View testID="your-stream" style={[styles.hero, value === null ? styles.bare : styles.withStar, { backgroundColor: l.ground }, lacquerShadow(l)]}>
      <PortionLeaf value={value} />
      {children}
    </View>
  );
}

/** No portion yet: the words and one button. */
function UnsetHero({ onPress, children }: { onPress: () => void; children?: ReactNode }) {
  const p = pageColours(useJariya());
  return (
    <Leaf value={null}>
      <Text style={[styles.eyebrow, { color: p.soft }]}>{copy.todayPortion}</Text>
      <Text style={[styles.title, { color: p.ink }]}>{copy.noGoal}</Text>
      <ActionButton variant="filled" label={copy.setGoal} onPress={onPress} />
      {children}
    </Leaf>
  );
}

/** A guest's hero: the same set-up card, and its button leads to an account, which is where a Daily Portion is kept. */
export function GuestPortionHero() {
  return <UnsetHero onPress={openSignUp} />;
}

/**
 * Today's portion on the Today screen, kept to about one row so the adhkar card below it is on
 * screen too: the amount, where it runs, and one star button on the gold rule that shows the day's progress.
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
    return <UnsetHero onPress={setUp}>{review ? <View style={styles.actions}>{review}</View> : null}</UnsetHero>;
  }

  const p = pageColours(j);
  const ink = { color: p.ink };
  const soft = { color: p.soft };
  const action = { color: p.action };
  const quiet = (label: string, onPress: () => void, outlined: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, outlined ? { borderWidth: 1, borderColor: p.action } : styles.plain, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.quietLabel, action]}>
        {label}
      </Text>
    </Pressable>
  );
  /** The words, then the star button. The words take a tap too, but a screen reader gets one button. */
  const lead = (words: ReactNode, value: number, label: string, to: HeroGo) => (
    <View style={styles.lead}>
      <Pressable accessible={false} focusable={false} onPress={() => run(to)} style={({ pressed }) => [styles.texts, pressed && styles.pressed]}>
        {words}
        <Text accessible={false} importantForAccessibility="no" accessibilityElementsHidden maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.action, action]}>
          {label}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => run(to)} style={({ pressed }) => [styles.star, pressed && styles.pressed]}>
        <PortionStar done={value >= 1} />
      </Pressable>
    </View>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <View style={styles.actions}>{quiet(copy.review(dueCount), () => go('/review'), true)}</View> : null;

  const card = (value: number, children: ReactNode) => (
    <Leaf value={value}>
      {children}
      {actions}
    </Leaf>
  );

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    const more = [view.by, view.streak, view.detail].filter(Boolean).join(' · ');
    return card(
      1,
      <>
        {lead(
          <>
            <View testID="done-pill" style={[styles.pill, { backgroundColor: p.pill }]}>
              <Icon name="check" color={p.mark} size={14} />
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillLabel, { color: p.mark }]}>
                {copy.doneToday}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, ink]}>
              {view.read}
            </Text>
            {more ? (
              <Text testID="done-more" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, soft]}>
                {more}
              </Text>
            ) : null}
          </>,
          1,
          view.action,
          view.go,
        )}
        {week.length > 0 ? (
          <View style={styles.under}>
            <WeekCircles days={week} ink={p.soft} mark={p.mark} page={p.page} label={(n, open) => copy.weekDrops(n, week.length, open)} />
          </View>
        ) : null}
      </>,
    );
  }

  if (view.kind === 'either') {
    const ahead = Math.max(0, ...view.rows.map((r) => r.fraction));
    return card(
      ahead,
      <>
        {lead(
          <>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, soft]}>
              {copy.todayPortion}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.summary, ink]}>
              {view.summary}
            </Text>
          </>,
          ahead,
          view.action,
          view.go,
        )}
        <View style={[styles.rows, styles.under]}>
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
              <View style={[styles.progressTrack, { backgroundColor: withAlpha(p.action, 0.22) }]}>
                <View style={[styles.progressFill, { width: `${r.fraction * 100}%`, backgroundColor: p.action }]} />
              </View>
            </View>
          ))}
        </View>
        {view.chooser ? <View style={styles.actions}>{quiet(copy.portionChooseHow, () => run({ kind: 'choose' }), false)}</View> : null}
      </>,
    );
  }

  const { done, goal } = view;
  const read = done / Math.max(goal, 1);
  return card(
    read,
    lead(
      <>
        <View style={styles.eyebrowRow}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, soft]}>
            {copy.todayPortion}
          </Text>
          <Text
            accessibilityRole="progressbar"
            accessibilityLabel={view.progressLabel}
            accessibilityValue={{ min: 0, max: goal, now: done }}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.count, soft]}
          >
            {done > 0 ? `${done}/${view.amount}` : view.amount}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, ink]}>
          {view.title}
        </Text>
        {view.detail ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.detail, soft]}>
            {view.detail}
          </Text>
        ) : null}
      </>,
      read,
      view.action,
      view.go,
    ),
  );
}

const styles = StyleSheet.create({
  hero: { marginHorizontal: 20, paddingVertical: PAD_Y, paddingStart: 18, gap: 10, borderRadius: HERO_RADIUS },
  bare: { paddingEnd: 18 },
  withStar: { minHeight: LEAF_MIN_HEIGHT },
  lead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingEnd: STAR_INSET },
  /** Rows below the star keep to the page. */
  under: { marginEnd: LEAF_MARGIN + 10 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  star: { marginTop: STAR_CENTRE_Y - STAR_SIZE / 2 - PAD_Y },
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
  // Without an outline its words line up with the text above.
  plain: { paddingHorizontal: 0 },
  quietLabel: { fontFamily: 'Inter-SemiBold', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  pill: { alignSelf: 'flex-start', minHeight: 22, borderRadius: 11, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  rows: { flexDirection: 'row', gap: 14 },
  row: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginEnd: LEAF_MARGIN },
});
