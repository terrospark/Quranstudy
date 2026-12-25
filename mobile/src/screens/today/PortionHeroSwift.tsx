import type { ReactNode } from 'react';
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
  shadow,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { useDailyPortionHistory } from '../../api/family';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { openSignUp } from '../../features/guest/GuestCards';
import { useLacquer } from '../../features/adhkar/Lacquer';
import { HERO_RADIUS } from '../../features/today/HeroBackdrop';
import { runHeroGo, type HeroGo } from '../../features/today/heroGo';
import { WeekCircles } from '../../features/today/WeekCircles';
import { LEAF_MARGIN, LEAF_MIN_HEIGHT, PortionLeaf, PortionStar, STAR_CENTRE_Y, STAR_INSET, STAR_SIZE, pageColours } from '../../features/today/PortionLeaf';
import { usePortionHero } from '../../features/today/usePortionHero';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftError, swiftFont, tappable } from '../../ui/swift';

const PASSAGE_ERROR = "Couldn't load today's passage.";
const WEEK = 7;
const PAD_Y = 14;
/** Rows below the star keep to the page. */
const UNDER = padding({ trailing: LEAF_MARGIN + 10 });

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
    <Background
      modifiers={[
        background(l.ground),
        cornerRadius(HERO_RADIUS),
        ...(l.glossy ? [shadow({ radius: 11, x: 0, y: 8, color: withAlpha(l.foot, 0.3) })] : []),
      ]}
    >
      <VStack
        testID="your-stream"
        alignment="leading"
        spacing={10}
        modifiers={[
          padding({ top: PAD_Y, bottom: PAD_Y, leading: 18, trailing: value === null ? 18 : 0 }),
          frame({ maxWidth: Infinity, minHeight: value === null ? undefined : LEAF_MIN_HEIGHT, alignment: 'topLeading' }),
        ]}
      >
        {children}
      </VStack>
      <Background.Content>
        <RNHostView>
          <PortionLeaf value={value} />
        </RNHostView>
      </Background.Content>
    </Background>
  );
}

/** No portion yet: the words and one button. */
function UnsetHero({ onPress, children }: { onPress: () => void; children?: ReactNode }) {
  const p = pageColours(useJariya());
  return (
    <Leaf value={null}>
      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(p.soft)]}>{copy.todayPortion}</Text>
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(p.ink)]}>{copy.noGoal}</Text>
      <SwiftButton label={copy.setGoal} onPress={onPress} />
      {children}
    </Leaf>
  );
}

/** A guest's hero: the same set-up card, and its button leads to an account, which is where a Daily Portion is kept. */
export function GuestPortionHeroSwift() {
  return <UnsetHero onPress={openSignUp} />;
}

/**
 * Today's portion in SwiftUI, kept to about one row so the adhkar card below it is on screen too:
 * the amount, where it runs, and one star button on the gold rule that shows the day's progress. Once the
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

  if (view.kind === 'unset') {
    return <UnsetHero onPress={setUp}>{review ? <HStack spacing={10}>{review}</HStack> : null}</UnsetHero>;
  }

  const p = pageColours(j);
  const ink = foregroundStyle(p.ink);
  const soft = foregroundStyle(p.soft);
  const action = foregroundStyle(p.action);
  const quiet = (label: string, onPress: () => void, outlined: boolean) => (
    <Button
      onPress={onPress}
      modifiers={[buttonStyle(outlined ? 'bordered' : 'borderless'), buttonBorderShape('capsule'), controlSize('regular'), tint(p.action), accessibilityLabel(label)]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 14), action, frame({ minHeight: 30 })]}>{label}</Text>
    </Button>
  );
  /** The words, then the star button. The words take a tap too, but VoiceOver gets one button. */
  const lead = (words: ReactNode, value: number, label: string, to: HeroGo) => (
    <HStack spacing={8} alignment="top" modifiers={[padding({ trailing: STAR_INSET })]}>
      <VStack
        alignment="leading"
        spacing={2}
        modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), contentShape(shapes.rectangle()), onTapGesture(() => run(to))]}
      >
        {words}
        <Text modifiers={[swiftFont('uiSemiBold', 14), action, accessibilityHidden(true)]}>{label}</Text>
      </VStack>
      {/* Drawn in RN and takes no touches, so the tap is the stack's. */}
      <ZStack
        testID="portion-star"
        modifiers={[
          frame({ width: STAR_SIZE, height: STAR_SIZE }),
          ...tappable(label, () => run(to)),
          padding({ top: STAR_CENTRE_Y - STAR_SIZE / 2 - PAD_Y }),
        ]}
      >
        <RNHostView matchContents>
          <PortionStar done={value >= 1} />
        </RNHostView>
      </ZStack>
    </HStack>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <HStack spacing={8} modifiers={[UNDER]}>{quiet(copy.review(dueCount), () => go('/review'), true)}</HStack> : null;

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    const more = [view.by, view.streak, view.detail].filter(Boolean).join(' · ');
    return (
      <Leaf value={1}>
        {lead(
          <>
            <HStack
              testID="done-pill"
              spacing={6}
              alignment="center"
              modifiers={[padding({ horizontal: 10, vertical: 3 }), background(p.pill), cornerRadius(11)]}
            >
              <Image systemName="checkmark" size={12} color={p.mark} />
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(p.mark)]}>{copy.doneToday}</Text>
            </HStack>
            <Text modifiers={[swiftFont('display', 20), ink]}>{view.read}</Text>
            {more ? <Text testID="done-more" modifiers={[swiftFont('ui', 13), soft]}>{more}</Text> : null}
          </>,
          1,
          view.action,
          view.go,
        )}
        {week.length > 0 ? (
          <RNHostView matchContents={{ vertical: true }}>
            <View style={{ marginEnd: LEAF_MARGIN + 10 }}>
              <WeekCircles days={week} ink={p.soft} mark={p.mark} page={p.page} label={(d, open) => copy.weekDrops(d, week.length, open)} />
            </View>
          </RNHostView>
        ) : null}
        {actions}
      </Leaf>
    );
  }

  if (view.kind === 'either') {
    const ahead = Math.max(0, ...view.rows.map((r) => r.fraction));
    return (
      <Leaf value={ahead}>
        {lead(
          <>
            <Text modifiers={[swiftFont('uiSemiBold', 13), soft]}>{copy.todayPortion}</Text>
            <Text modifiers={[swiftFont('display', 18), ink]}>{view.summary}</Text>
          </>,
          ahead,
          view.action,
          view.go,
        )}
        <HStack spacing={14} alignment="bottom" modifiers={[UNDER]}>
          {view.rows.map((r) => (
            <VStack
              key={r.way}
              testID={`hero-row-${r.way}`}
              alignment="leading"
              spacing={6}
              modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), accessibilityLabel(`${r.label}: ${r.progress}`)]}
            >
              <Text modifiers={[swiftFont('ui', 13), ink]}>{r.progress}</Text>
              <ProgressView value={r.fraction} modifiers={[progressViewStyle('linear'), tint(p.action)]} />
            </VStack>
          ))}
        </HStack>
        {view.chooser ? <HStack spacing={8} modifiers={[UNDER]}>{quiet(copy.portionChooseHow, () => run({ kind: 'choose' }), false)}</HStack> : null}
        {actions}
      </Leaf>
    );
  }

  const { done, goal } = view;
  const read = done / Math.max(goal, 1);
  return (
    <Leaf value={read}>
      {lead(
        <>
          <HStack spacing={8} alignment="center">
            <Text modifiers={[swiftFont('uiSemiBold', 13), soft]}>{copy.todayPortion}</Text>
            <Text testID="portion-count" modifiers={[swiftFont('ui', 13), soft, accessibilityLabel(view.progressLabel)]}>
              {done > 0 ? `${done}/${view.amount}` : view.amount}
            </Text>
          </HStack>
          <Text modifiers={[swiftFont('display', 20), ink]}>{view.title}</Text>
          {view.detail ? <Text modifiers={[swiftFont('ui', 13), soft]}>{view.detail}</Text> : null}
        </>,
        read,
        view.action,
        view.go,
      )}
      {actions}
    </Leaf>
  );
}
