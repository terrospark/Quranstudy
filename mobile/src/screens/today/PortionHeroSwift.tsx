import { router } from 'expo-router';
import { Text as RNText } from 'react-native';
import { Button, HStack, ProgressView, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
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
import { Drops } from '../../features/river/WeekDrops';
import { heroColours } from '../../features/today/heroColours';
import { usePortionHero } from '../../features/today/usePortionHero';
import { haptics } from '../../haptics';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';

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
      <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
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
  if (view.kind === 'loading') return <SwiftLoading label="Loading" />;

  const go = (path: string) => {
    void haptics.select();
    router.push(path as never);
  };
  const setUp = () => {
    void haptics.select();
    router.push({ pathname: '/family/daily-goal', params: { id: learnerId } });
  };
  const review = dueCount > 0 ? <SwiftButton variant="tinted" fill={false} label={copy.review(dueCount)} onPress={() => go('/review')} /> : null;
  const eyebrow = <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.todayPortion}</Text>;

  if (view.kind === 'unset') {
    return (
      <SwiftCard testID="your-stream">
        {eyebrow}
        <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.noGoal}</Text>
        <SwiftButton label={copy.setGoal} onPress={setUp} />
        {review ? <HStack spacing={10}>{review}</HStack> : null}
      </SwiftCard>
    );
  }

  if (view.kind === 'done') {
    const week = history.slice(-WEEK);
    return (
      <SwiftCard testID="your-stream">
        {eyebrow}
        <VStack alignment="leading" spacing={4}>
          <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.doneToday}</Text>
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{view.read}</Text>
          {view.detail ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{view.detail}</Text> : null}
        </VStack>
        {week.length > 0 || view.streak ? (
          <HStack spacing={12} alignment="center">
            {week.length > 0 ? (
              <RNHostView matchContents>
                <Drops days={week} label={(done, open) => copy.weekDrops(done, week.length, open)} />
              </RNHostView>
            ) : null}
            {view.streak ? <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.ink)]}>{view.streak}</Text> : null}
            <Spacer />
          </HStack>
        ) : null}
        <HStack spacing={10}>
          <SwiftButton variant="tinted" fill={false} label={copy.keepReading} onPress={() => go(view.path)} />
          {review}
          <SwiftButton variant="plain" fill={false} label={copy.changePortion} onPress={setUp} />
        </HStack>
      </SwiftCard>
    );
  }

  const c = heroColours(j);
  const { done, goal, unit } = view;
  const ink = foregroundStyle(c.ink);
  const quiet = (label: string, onPress: () => void, outlined: boolean) => (
    <Button
      onPress={onPress}
      modifiers={[buttonStyle(outlined ? 'bordered' : 'borderless'), buttonBorderShape('capsule'), controlSize('large'), tint(c.ink), accessibilityLabel(label)]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 15), ink]}>{label}</Text>
    </Button>
  );
  return (
    <VStack
      testID="your-stream"
      alignment="leading"
      spacing={12}
      modifiers={[
        padding({ horizontal: 20, vertical: 20 }),
        frame({ maxWidth: Infinity, alignment: 'leading' }),
        background({ type: 'linearGradient', colors: c.stops, startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } }),
        cornerRadius(shape.cardRadius),
      ]}
    >
      <HStack spacing={8} alignment="center">
        <Text modifiers={[swiftFont('uiMedium', 13), ink]}>{copy.todayPortion}</Text>
        <Spacer />
        <Text modifiers={[swiftFont('uiMedium', 13), ink]}>{`${done}/${goal}`}</Text>
      </HStack>
      <Text modifiers={[swiftFont('display', 34), ink]}>{view.amount}</Text>
      {view.arabic ? (
        <RNHostView matchContents={{ vertical: true }}>
          {/* Amiri Quran carries tall marks above and below the line: the generous line height keeps them clear. */}
          <RNText
            accessibilityLanguage="ar"
            style={{ fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 60, textAlign: 'center', writingDirection: 'rtl', color: c.ink }}
          >
            {view.arabic}
          </RNText>
        </RNHostView>
      ) : null}
      <VStack alignment="leading" spacing={4}>
        <Text modifiers={[swiftFont('uiSemiBold', 20), ink]}>{view.title}</Text>
        {view.detail ? <Text modifiers={[swiftFont('ui', 14), ink]}>{view.detail}</Text> : null}
      </VStack>
      <ProgressView
        value={done / Math.max(goal, 1)}
        modifiers={[
          progressViewStyle('linear'),
          tint(c.ink),
          accessibilityLabel(`${done} of ${goal} ${copy.unitLabel(goal, unit)} read`),
          accessibilityValue(`${done} of ${goal}`),
        ]}
      />
      <Button
        onPress={() => go(view.path)}
        modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('capsule'), controlSize('large'), tint(c.buttonFill), accessibilityLabel(view.action)]}
      >
        <HStack testID="swift-button-label" spacing={8} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
          <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(c.buttonInk), multilineTextAlignment('center')]}>{view.action}</Text>
        </HStack>
      </Button>
      <HStack spacing={10}>
        {dueCount > 0 ? quiet(copy.review(dueCount), () => go('/review'), true) : null}
        {quiet(copy.changePortion, setUp, false)}
      </HStack>
    </VStack>
  );
}
