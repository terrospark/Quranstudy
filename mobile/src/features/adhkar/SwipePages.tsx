/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { isValidElement, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { followed, startsInside, swipeDecision, type SwipeTurn } from "./swipe";

const SPRING = { damping: 26, stiffness: 260, mass: 0.9 } as const;
/** How long a page turned by a swipe takes to leave; the next one then comes in as a turn by button does. */
const LEAVE_MS = 140;
/** If no new page arrives after a swipe (nothing was there to turn to), the page comes back after this. */
const RETURN_AFTER_MS = 300;

interface Props {
  rtl: boolean;
  reduceMotion: boolean;
  canNext: boolean;
  canPrevious: boolean;
  onTurn(to: SwipeTurn): void;
  children: ReactNode;
  /** Set under the page and swiped with it, but never moved: the counter's dock. */
  foot?: ReactNode;
}

/**
 * Lets a page be turned with a swipe: the page follows the finger, then either turns (far or fast
 * enough, towards a page that exists: it slides away and the next page arrives) or springs back. A swipe past the last page, or the first, is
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
  foot,
}: Props) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const inside = useSharedValue(true);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width),
    [],
  );

  // The page in view: its element key changes when the page turns. A page that left with a swipe is
  // put back in place only then, so the old page never flashes back before the new one is drawn.
  const pageKey = isValidElement(children) ? children.key : null;
  useEffect(() => {
    x.value = 0;
  }, [pageKey, x]);
  const turnTo = useCallback(
    (to: SwipeTurn) => {
      onTurn(to);
      // Setting a shared value after the screen has gone is harmless, so the timer is not kept.
      setTimeout(() => {
        if (x.value !== 0) x.value = withSpring(0, SPRING);
      }, RETURN_AFTER_MS);
    },
    [onTurn, x],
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
        const allowed =
          (turn === "next" && canNext) || (turn === "previous" && canPrevious);
        if (!turn || !allowed) {
          x.value = withSpring(0, SPRING);
          return;
        }
        if (reduceMotion) {
          runOnJS(turnTo)(turn);
          return;
        }
        // The page carries on the way it was pushed and leaves; the next one arrives behind it.
        const away = e.translationX < 0 ? -width : width;
        x.value = withTiming(away, { duration: LEAVE_MS }, (finished) => {
          if (finished) runOnJS(turnTo)(turn);
        });
      })
      .onFinalize((_e, success) => {
        if (!success && x.value !== 0) x.value = withSpring(0, SPRING);
      });
  }, [
    hasPan,
    width,
    rtl,
    reduceMotion,
    canNext,
    canPrevious,
    turnTo,
    inside,
    x,
  ]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const body = (
    <View collapsable={false} style={styles.fill}>
      <Animated.View
        testID="adhkar-swipe"
        style={[styles.fill, style]}
        onLayout={onLayout}
      >
        {children}
      </Animated.View>
      {foot}
    </View>
  );
  return gesture ? (
    <GestureDetector gesture={gesture}>{body}</GestureDetector>
  ) : (
    body
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
