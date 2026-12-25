import { router } from '../../navigation/router';
import { Background, Button, HStack, Image, ProgressView, RNHostView, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityHidden,
  accessibilityLabel,
  background,
  buttonBorderShape,
  buttonStyle,
  contentShape,
  controlSize,
  cornerRadius,
  foregroundStyle,
  frame,
  onTapGesture,
  padding,
  progressViewStyle,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useDailyPortionHistory } from '../../api/family';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { openSignUp } from '../../features/guest/GuestCards';
import { HERO_RADIUS, HeroBackdrop } from '../../features/today/HeroBackdrop';
import { runHeroGo, type HeroGo } from '../../features/today/heroGo';
import { WeekCircles } from '../../features/today/WeekCircles';
import { heroColours } from '../../features/today/heroColours';
import { PortionRing, RING_SIZE } from '../../features/today/PortionRing';
import { usePortionHero } from '../../features/today/usePortionHero';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, swiftFont, tappable } from '../../ui/swift';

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
export function GuestPortionHeroSwift() {
  const j = useJariya();
  return (
    <SwiftCard testID="your-stream">
      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
      <SwiftButton label={copy.setGoal} onPress={openSignUp} />
    </SwiftCard>
  );
}

/**
 * Today's portion in SwiftUI, kept to about one row so the adhkar card below it is on screen too:
 * the amount, where it runs, and one round button with the day's progress as its ring. Once the
 * portion is read it shows the week as well. What it says comes from `usePortionHero`, shared with the
 * React Native twin.
 */
export function PortionHeroSwift({ learnerId, state, error, onRetry, dueCount = 0 }: Props) {
  const j = useJariya();
  const view = usePortionHero(state);
  const history = useDailyPortionHistory(learnerId, WEEK).data ?? [];

  if (error) return <SwiftError error={error} onRetry={onRetry} />;
  if (state?.portionError) return <SwiftError error={new Error(PASSAGE_ERROR)} onRetry={onRetry} />;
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
  const review = dueCount > 0 ? <SwiftButton variant="tinted" fill={false} label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;
  const eyebrow = <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>;

  if (view.kind === 'unset') {
    return (
      <SwiftCard testID="your-stream">
        {eyebrow}
        <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
        <SwiftButton label={copy.setGoal} onPress={setUp} />
        {review ? <HStack spacing={10}>{review}</HStack> : null}
      </SwiftCard>
    );
  }

  const c = heroColours(j);
  const ink = foregroundStyle(c.ink);
  const card = (children: React.ReactNode) => (
    <Background modifiers={[background(c.fill), cornerRadius(HERO_RADIUS)]}>
      <VStack
        testID="your-stream"
        alignment="leading"
        spacing={10}
        modifiers={[padding({ horizontal: 18, vertical: 14 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
        {children}
      </VStack>
      <Background.Content>
        <RNHostView>
          <HeroBackdrop fill={c.fill} ink={c.ink} metal={j.gold} rim={HERO_RADIUS} lit={view.kind === 'done'} />
        </RNHostView>
      </Background.Content>
    </Background>
  );
  const quiet = (label: string, onPress: () => void, outlined: boolean) => (
    <Button
      onPress={onPress}
      modifiers={[buttonStyle(outlined ? 'bordered' : 'borderless'), buttonBorderShape('capsule'), controlSize('regular'), tint(c.ink), accessibilityLabel(label)]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 14), ink, frame({ minHeight: 30 })]}>{label}</Text>
    </Button>
  );
  /** The words, then the ring button. The words take a tap too, but VoiceOver gets one button. */
  const lead = (words: React.ReactNode, value: number, label: string, to: HeroGo) => (
    <HStack spacing={14} alignment="center">
      <VStack
        alignment="leading"
        spacing={2}
        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), contentShape(shapes.rectangle()), onTapGesture(() => run(to))]}
      >
        {words}
        <Text modifiers={[swiftFont('uiSemiBold', 14), ink, accessibilityHidden(true)]}>{label}</Text>
      </VStack>
      {/* Drawn in RN and takes no touches, so the tap is the stack's. */}
      <ZStack testID="portion-ring" modifiers={[frame({ width: RING_SIZE, height: RING_SIZE }), ...tappable(label, () => run(to))]}>
        <RNHostView matchContents>
          <PortionRing value={value} colours={c} />
        </RNHostView>
      </ZStack>
    </HStack>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <HStack spacing={8}>{quiet(copy.review(dueCount), () => go('/review'), true)}</HStack> : null;

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    const more = [view.by, view.streak, view.detail].filter(Boolean).join(' · ');
    return card(
      <>
        {lead(
          <>
            <HStack
              testID="done-pill"
              spacing={6}
              alignment="center"
              modifiers={[padding({ horizontal: 10, vertical: 4 }), background(c.pillFill), cornerRadius(13)]}
            >
              <Image systemName="checkmark" size={12} color={c.pillInk} />
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(c.pillInk)]}>{copy.doneToday}</Text>
            </HStack>
            <Text modifiers={[swiftFont('display', 20), ink]}>{view.read}</Text>
            {more ? <Text testID="done-more" modifiers={[swiftFont('ui', 13), ink]}>{more}</Text> : null}
          </>,
          1,
          view.action,
          view.go,
        )}
        {week.length > 0 ? (
          <RNHostView matchContents={{ vertical: true }}>
            <WeekCircles days={week} ink={c.ink} fill={c.fill} label={(d, open) => copy.weekDrops(d, week.length, open)} />
          </RNHostView>
        ) : null}
        {actions}
      </>,
    );
  }

  if (view.kind === 'either') {
    return card(
      <>
        {lead(
          <>
            <Text modifiers={[swiftFont('uiSemiBold', 13), ink]}>{copy.todayPortion}</Text>
            <Text modifiers={[swiftFont('display', 18), ink]}>{view.summary}</Text>
          </>,
          Math.max(0, ...view.rows.map((r) => r.fraction)),
          view.action,
          view.go,
        )}
        <HStack spacing={14} alignment="bottom">
          {view.rows.map((r) => (
            <VStack
              key={r.way}
              testID={`hero-row-${r.way}`}
              alignment="leading"
              spacing={6}
              modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), accessibilityLabel(`${r.label}: ${r.progress}`)]}
            >
              <Text modifiers={[swiftFont('ui', 13), ink]}>{r.progress}</Text>
              <ProgressView value={r.fraction} modifiers={[progressViewStyle('linear'), tint(c.ink)]} />
            </VStack>
          ))}
        </HStack>
        {view.chooser ? <HStack spacing={8}>{quiet(copy.portionChooseHow, () => run({ kind: 'choose' }), false)}</HStack> : null}
        {actions}
      </>,
    );
  }

  const { done, goal } = view;
  return card(
    <>
      {lead(
        <>
          <HStack spacing={8} alignment="center">
            <Text modifiers={[swiftFont('uiSemiBold', 13), ink]}>{copy.todayPortion}</Text>
            <Text testID="portion-count" modifiers={[swiftFont('ui', 13), ink, accessibilityLabel(view.progressLabel)]}>
              {done > 0 ? `${done}/${view.amount}` : view.amount}
            </Text>
          </HStack>
          <Text modifiers={[swiftFont('display', 20), ink]}>{view.title}</Text>
          {view.detail ? <Text modifiers={[swiftFont('ui', 13), ink]}>{view.detail}</Text> : null}
        </>,
        done / Math.max(goal, 1),
        view.action,
        view.go,
      )}
      {actions}
    </>,
  );
}
