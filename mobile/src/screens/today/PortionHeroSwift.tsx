import { router } from '../../navigation/router';
import { Text as RNText } from 'react-native';
import { Background, Button, HStack, Image, ProgressView, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  background,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  cornerRadius,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useDailyPortionHistory } from '../../api/family';
import type { DailyPortionState } from '../../api/types';
import { copy } from '../../copy';
import { openSignUp } from '../../features/guest/GuestCards';
import { HeroBackdrop } from '../../features/today/HeroBackdrop';
import { runHeroGo, type HeroGo } from '../../features/today/heroGo';
import { WeekCircles } from '../../features/today/WeekCircles';
import { heroColours } from '../../features/today/heroColours';
import { usePortionHero } from '../../features/today/usePortionHero';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, swiftFont } from '../../ui/swift';

const PASSAGE_ERROR = "Couldn't load today's passage.";
const WEEK = 7;
const HERO_RADIUS = 28;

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
 * Today's portion in SwiftUI, leading the Today screen: the amount, where it runs, its first ayah
 * when that is short, and the one button that opens it. Once the portion is read the hero goes
 * quiet and shows the week instead. What it says comes from `usePortionHero`, shared with the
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
  const soft = foregroundStyle(c.ink);
  const card = (children: React.ReactNode) => (
    <Background modifiers={[background(c.fill), cornerRadius(HERO_RADIUS)]}>
      <VStack
        testID="your-stream"
        alignment="leading"
        spacing={16}
        modifiers={[padding({ top: 22, leading: 20, trailing: 20, bottom: 20 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
      >
        {children}
      </VStack>
      <Background.Content>
        <RNHostView>
          <HeroBackdrop ink={c.ink} metal={j.gold} />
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
  const main = (label: string, to: HeroGo) => (
    <Button
      onPress={() => run(to)}
      modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('capsule'), controlSize('large'), tint(c.buttonFill), accessibilityLabel(label)]}
    >
      <HStack testID="swift-button-label" spacing={8} alignment="center" modifiers={[frame({ maxWidth: Infinity, minHeight: 24 })]}>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(c.buttonInk), multilineTextAlignment('center')]}>{label}</Text>
      </HStack>
    </Button>
  );
  // The board gives the hero one button. Changing the portion lives in Settings ("Daily portion").
  const actions = dueCount > 0 ? <HStack spacing={8}>{quiet(copy.review(dueCount), () => go('/review'), true)}</HStack> : null;

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    return card(
      <>
        <HStack spacing={8} alignment="center">
          <Text modifiers={[swiftFont('uiSemiBold', 14), ink]}>{copy.todayPortion}</Text>
          <Spacer />
          <HStack
            testID="done-pill"
            spacing={6}
            alignment="center"
            modifiers={[padding({ horizontal: 12, vertical: 6 }), background(c.pillFill), cornerRadius(15)]}
          >
            <Image systemName="checkmark" size={12} color={c.pillInk} />
            <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(c.pillInk)]}>{copy.doneToday}</Text>
          </HStack>
        </HStack>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('display', 24), ink]}>{view.read}</Text>
          {view.by ? <Text testID="done-by" modifiers={[swiftFont('ui', 14), soft]}>{view.by}</Text> : null}
          {view.streak ? <Text modifiers={[swiftFont('ui', 14), soft]}>{view.streak}</Text> : null}
          {view.detail ? <Text modifiers={[swiftFont('ui', 14), soft]}>{view.detail}</Text> : null}
        </VStack>
        {week.length > 0 ? (
          <RNHostView matchContents={{ vertical: true }}>
            <WeekCircles days={week} ink={c.ink} fill={c.fill} label={(d, open) => copy.weekDrops(d, week.length, open)} />
          </RNHostView>
        ) : null}
        {main(view.action, view.go)}
        {actions}
      </>,
    );
  }

  if (view.kind === 'either') {
    return card(
      <>
        <Text modifiers={[swiftFont('uiSemiBold', 14), ink]}>{copy.todayPortion}</Text>
        <Text modifiers={[swiftFont('display', 22), ink]}>{view.summary}</Text>
        {view.rows.map((r) => (
          <VStack
            key={r.way}
            testID={`hero-row-${r.way}`}
            alignment="leading"
            spacing={6}
            modifiers={[accessibilityLabel(`${r.label}: ${r.progress}`)]}
          >
            <Text modifiers={[swiftFont('ui', 14), soft]}>{r.progress}</Text>
            <ProgressView value={r.fraction} modifiers={[progressViewStyle('linear'), tint(c.ink)]} />
          </VStack>
        ))}
        {main(view.action, view.go)}
        {view.chooser ? <HStack spacing={8}>{quiet(copy.portionChooseHow, () => run({ kind: 'choose' }), false)}</HStack> : null}
        {actions}
      </>,
    );
  }

  const { done, goal } = view;
  return card(
    <>
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('uiSemiBold', 14), ink]}>{copy.todayPortion}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('ui', 14), ink]}>{done > 0 ? `${done}/${view.amount}` : view.amount}</Text>
      </HStack>
      {view.arabic ? (
        <RNHostView matchContents={{ vertical: true }}>
          {/* Amiri Quran carries tall marks above and below the line: the generous line height keeps them clear. */}
          <RNText
            accessibilityLanguage="ar"
            style={{ fontFamily: 'AmiriQuran', fontSize: 30, lineHeight: 68, textAlign: 'center', writingDirection: 'rtl', color: c.ink }}
          >
            {view.arabic}
          </RNText>
        </RNHostView>
      ) : null}
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[swiftFont('display', 22), ink]}>{view.title}</Text>
        {view.detail ? <Text modifiers={[swiftFont('ui', 14), soft]}>{view.detail}</Text> : null}
      </VStack>
      {done > 0 ? (
        <ProgressView
          value={done / Math.max(goal, 1)}
          modifiers={[
            progressViewStyle('linear'),
            tint(c.ink),
            accessibilityLabel(view.progressLabel),
            accessibilityValue(`${done} of ${goal}`),
          ]}
        />
      ) : null}
      {main(view.action, view.go)}
      {actions}
    </>,
  );
}
