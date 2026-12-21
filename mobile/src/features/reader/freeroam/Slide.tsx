import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useA11y } from '../../../ui/a11y';

interface Props {
  shown: boolean;
  /** Points it slides by when tucked. */
  offset: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
}

/** Slides and fades its children in and out; used by the chrome where there is no SwiftUI glass. */
export function Slide({ shown, offset, style, children, testID }: Props) {
  const { reduceMotion } = useA11y();
  const progress = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    const target = shown ? 1 : 0;
    progress.value = reduceMotion ? target : withTiming(target, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [progress, reduceMotion, shown]);
  const motion = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * offset }],
  }));
  return (
    <Animated.View testID={testID} pointerEvents={shown ? 'box-none' : 'none'} style={[style, motion]}>
      {children}
    </Animated.View>
  );
}
