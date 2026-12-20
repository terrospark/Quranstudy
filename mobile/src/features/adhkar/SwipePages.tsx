/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { followed, startsInside, swipeDecision, type SwipeTurn } from "./swipe";

const SPRING = { damping: 26, stiffness: 260, mass: 0.9 } as const;

interface Props {
  rtl: boolean;
  reduceMotion: boolean;
  canNext: boolean;
  canPrevious: boolean;
  onTurn(to: SwipeTurn): void;
  children: ReactNode;
}

/**
 * Lets a page be turned with a swipe: the page follows the finger, then either turns (far or fast
 * enough, towards a page that exists) or springs back. A swipe past the last page, or the first, is
 * felt as resistance and nothing more. It leaves taps and vertical scrolling alone (the drag only
 * starts after 24 points sideways, and gives way at 12 up or down), and does not take swipes that
 * begin at the screen's edge. With Reduce Motion the page does not follow: it turns on release.
 */
export function SwipePages({
  rtl,
  reduceMotion,
  canNext,
  canPrevious,
  onTurn,
  children,
}: Props) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const inside = useSharedValue(true);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width),
    [],
  );

  const hasPan = typeof Gesture?.Pan === "function";
  const gesture = useMemo(() => {
    if (!hasPan) return null;
    return Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-12, 12])
      .onBegin((e) => {
        inside.value = startsInside(e.absoluteX, width);
      })
      .onUpdate((e) => {
        if (!inside.value || reduceMotion) return;
        x.value = followed(e.translationX, rtl, canNext, canPrevious);
      })
      .onEnd((e) => {
        if (!inside.value) return;
        const turn = swipeDecision(e.translationX, e.velocityX, width, rtl);
        x.value = withSpring(0, SPRING);
        if (turn === "next" && canNext) runOnJS(onTurn)("next");
        else if (turn === "previous" && canPrevious)
          runOnJS(onTurn)("previous");
      })
      .onFinalize(() => {
        if (x.value !== 0) x.value = withSpring(0, SPRING);
      });
  }, [
    hasPan,
    width,
    rtl,
    reduceMotion,
    canNext,
    canPrevious,
    onTurn,
    inside,
    x,
  ]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const body = (
    <Animated.View
      testID="adhkar-swipe"
      style={[styles.fill, style]}
      onLayout={onLayout}
    >
      {children}
    </Animated.View>
  );
  return gesture ? (
    <GestureDetector gesture={gesture}>{body}</GestureDetector>
  ) : (
    body
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
