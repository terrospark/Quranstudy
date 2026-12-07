import { Host, HStack } from '@expo/ui/swift-ui';
import { frame, glassEffect } from '@expo/ui/swift-ui/modifiers';
import { memo, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { quranLtr } from '../../../ui/quranDirection';
import { useLiquidGlass } from '../../../ui/native/liquidGlass';
import { withAlpha } from '../../reader/freeroam/GlassHost';
import { RubStar } from './RubStar';

export interface DockAyah {
  key: string;
  /** Arabic-Indic numeral. */
  label: string;
  state: 'todo' | 'current' | 'done';
}

export interface ReciteControlsProps {
  status: string;
  listening: boolean;
  finished: boolean;
  /** Paused or stuck: peeking is allowed. */
  canPeek: boolean;
  /** Reciting is possible here (not blocked): without it the dock and star are not shown. */
  canStart: boolean;
  ayat: DockAyah[];
  ink: string;
  accent: string;
  dark: boolean;
  reduced: boolean;
  /**
   * The screen has finished opening. Glass made while the screen is still sliding in draws at the wrong size
   * and then jumps, so the controls appear once it has settled. Defaults to true.
   */
  ready?: boolean;
  onClose(): void;
  onStar(): void;
  onStyle(): void;
  onPeekIn(e: GestureResponderEvent): void;
  onPeekOut(e: GestureResponderEvent): void;
  onWatch(): void;
}

const ROUND = 44;
const DOCK_H = 64;
const STAR = 52;

/**
 * The floating controls over the page. One layout in React Native for every platform; on iOS 26 with glass on,
 * each control sits on a SwiftUI Liquid Glass shape (the star is a solid accent disc on the dock's glass), elsewhere on
 * the app's frosted chrome. The page under them is still, so the glass samples a still image.
 */
export const ReciteControls = memo(function ReciteControls(p: ReciteControlsProps) {
  const insets = useSafeAreaInsets();
  const liquid = useLiquidGlass();
  const scheme = p.dark ? 'dark' : 'light';
  if (p.ready === false) return null;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 6 }]}>
      <View pointerEvents="box-none" style={styles.top}>
        <Round liquid={liquid} scheme={scheme} label={copy.reciteClose} onPress={p.onClose} testID="recite-close">
          <Icon name="close" color={p.ink} size={18} />
        </Round>
        <Surface liquid={liquid} scheme={scheme} height={36} radius={18} style={styles.status}>
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={1}
            style={[styles.statusText, { color: p.ink }]}
            testID="recite-status"
          >
            {p.status}
          </Text>
        </Surface>
        <Round liquid={liquid} scheme={scheme} label={copy.reciteStyle} onPress={p.onStyle} testID="recite-style">
          <Text style={[styles.aa, { color: p.ink }]}>Aa</Text>
        </Round>
      </View>

      {/* Absolute children ignore the parent's padding, so the home-indicator inset is applied here. */}
      <View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + 10 }]}>
        {p.canPeek && !p.finished ? (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.recitePeek}
              onPressIn={p.onPeekIn}
              onPressOut={p.onPeekOut}
              testID="recite-peek"
            >
              <Surface liquid={liquid} scheme={scheme} height={40} radius={20} tint={p.accent} style={styles.peek}>
                <Text style={[styles.peekText, { color: p.ink }]}>{copy.recitePeek}</Text>
              </Surface>
            </Pressable>
          </View>
        ) : null}

        {p.canStart || p.finished ? (
        <Surface liquid={liquid} scheme={scheme} height={DOCK_H} radius={DOCK_H / 2} style={styles.dock}>
          {p.finished ? (
            <Pressable accessibilityRole="button" onPress={p.onWatch} style={styles.watch} testID="recite-watch">
              <Text style={[styles.watchText, { color: p.ink }]}>{copy.reciteWatch}</Text>
            </Pressable>
          ) : (
            <View style={styles.ayat} accessible={false} importantForAccessibility="no-hide-descendants">
              {p.ayat.map((a) => (
                <AyahMark key={a.key} label={a.label} state={a.state} ink={p.ink} accent={p.accent} />
              ))}
            </View>
          )}
          <Star
            listening={p.listening}
            reduced={p.reduced}
            accent={p.accent}
            label={p.listening ? copy.pause : copy.reciteStart}
            onPress={p.onStar}
          />
        </Surface>
        ) : null}
      </View>
    </View>
  );
});

/** A rounded glass (or frosted) shape behind React Native content. */
function Surface({
  liquid,
  scheme,
  height,
  radius,
  tint,
  style,
  children,
}: {
  liquid: boolean;
  scheme: 'light' | 'dark';
  height: number;
  radius: number;
  tint?: string;
  style?: object;
  children: React.ReactNode;
}) {
  const modifiers = useMemo(
    () => [
      // An exact height, like the reader's GlassHost: a flexible one is cut short wherever iOS's safe area
      // reaches the host, which drew the dock's glass half height, above its content.
      frame({ maxWidth: Number.POSITIVE_INFINITY, minHeight: height, maxHeight: height }),
      glassEffect({
        glass: { variant: 'regular', interactive: true, ...(tint ? { tint: withAlpha(tint, 0.35) } : {}) },
        shape: 'roundedRectangle',
        cornerRadius: radius,
      }),
    ],
    [height, radius, tint],
  );
  if (liquid) {
    return (
      <View style={[{ height, borderRadius: radius }, style]}>
        <Host colorScheme={scheme} style={[styles.host, { height }]} pointerEvents="none" ignoreSafeArea="all">
          <HStack modifiers={modifiers}>{null}</HStack>
        </Host>
        {children}
      </View>
    );
  }
  return (
    <Glass kind="chrome" radius={radius} style={[{ height, overflow: 'hidden' }, style]}>
      {tint ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(tint, 0.14) }]} /> : null}
      {children}
    </Glass>
  );
}

function Round({
  liquid,
  scheme,
  label,
  onPress,
  testID,
  children,
}: {
  liquid: boolean;
  scheme: 'light' | 'dark';
  label: string;
  onPress(): void;
  testID: string;
  children: React.ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} testID={testID}>
      <Surface liquid={liquid} scheme={scheme} height={ROUND} radius={ROUND / 2} style={styles.round}>
        {children}
      </Surface>
    </Pressable>
  );
}

const AyahMark = memo(function AyahMark({ label, state, ink, accent }: { label: string; state: DockAyah['state']; ink: string; accent: string }) {
  const done = state === 'done';
  return (
    <View
      style={[
        styles.mark,
        {
          borderColor: state === 'todo' ? withAlpha(ink, 0.25) : accent,
          backgroundColor: done ? accent : 'transparent',
        },
      ]}
    >
      <Text style={[styles.markText, { color: done ? '#fff' : state === 'current' ? accent : withAlpha(ink, 0.55) }]}>{label}</Text>
    </View>
  );
});

/** The star turns slowly while listening; it stands still otherwise and whenever motion is reduced. */
function Star({
  listening,
  reduced,
  accent,
  label,
  onPress,
}: {
  listening: boolean;
  reduced: boolean;
  accent: string;
  label: string;
  onPress(): void;
}) {
  const turn = useSharedValue(0);
  useEffect(() => {
    if (listening && !reduced) {
      turn.value = withRepeat(withTiming(turn.value + 360, { duration: 14000, easing: Easing.linear }), -1, false);
    } else {
      cancelAnimation(turn);
    }
    return () => cancelAnimation(turn);
  }, [listening, reduced, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: listening }}
      onPress={onPress}
      hitSlop={6}
      testID="recite-star"
    >
      {/* A solid disc, not a second glass shape: glass laid over the dock's glass draws badly. */}
      <View style={[styles.star, { backgroundColor: accent }]}>
        <Animated.View style={spin}>
          <RubStar size={30} color="#fff" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', top: 0, left: 0, right: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  round: { width: ROUND, alignItems: 'center', justifyContent: 'center' },
  status: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  statusText: { fontSize: 14, fontWeight: '500' },
  aa: { fontSize: 15, fontWeight: '600' },
  bottom: { position: 'absolute', left: 14, right: 14, bottom: 0, alignItems: 'center', gap: 10 },
  peek: { justifyContent: 'center', paddingHorizontal: 18 },
  peekText: { fontSize: 14, fontWeight: '500' },
  dock: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 6 },
  ayat: { ...quranLtr, flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  mark: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: 12, fontWeight: '600' },
  watch: { flex: 1, height: DOCK_H, justifyContent: 'center' },
  watchText: { fontSize: 15, fontWeight: '600' },
  star: { width: STAR, height: STAR, borderRadius: STAR / 2, alignItems: 'center', justifyContent: 'center' },
});
