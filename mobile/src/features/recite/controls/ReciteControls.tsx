import { Host, HStack } from '@expo/ui/swift-ui';
import { frame, glassEffect } from '@expo/ui/swift-ui/modifiers';
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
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
import { inkOn } from '../../../theme/contrast';
import { RubStar } from './RubStar';

export interface DockAyah {
  key: string;
  /** Arabic-Indic numeral. */
  label: string;
  state: 'todo' | 'current' | 'done';
}

export interface ReciteControlsProps {
  status: string;
  /** Keeps a screen reader from speaking status changes, which an open microphone would hear. */
  hushed?: boolean;
  listening: boolean;
  finished: boolean;
  /** Paused or stuck: peeking is allowed. */
  canPeek: boolean;
  /** Reciting is possible here (not blocked): without it the dock and star are not shown. */
  canStart: boolean;
  ayat: DockAyah[];
  /** The ayat just asked for are still loading: the star waits. */
  busy?: boolean;
  /** Before starting: moves where the passage ends by one ayah (screen readers adjust the dock). */
  onStep?: (by: 1 | -1) => void;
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
const STATUS_H = 44;
const MARK = 26;
const MARK_GAP = 8;
const BEAD = 10;
const BEAD_GAP = 6;
/**
 * The status capsule has a fixed height (the glass needs one), so its text grows only so far (two 18pt lines
 * at 1.2x are 43pt), and the text box is held to the capsule so a long line shrinks rather than spills.
 */
const STATUS_FONT_SCALE = 1.2;

/** True when every numbered mark fits the dock's width; otherwise the dock draws small beads instead. */
export const marksFit = (count: number, width: number) => count * MARK + Math.max(0, count - 1) * MARK_GAP <= width;
/** True when the small beads (one of them the larger current one) fit; otherwise the dock draws one bar. */
export const beadsFit = (count: number, width: number) => count * BEAD + 4 + Math.max(0, count - 1) * BEAD_GAP <= width;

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
        <Surface liquid={liquid} scheme={scheme} height={STATUS_H} radius={STATUS_H / 2} style={styles.status}>
          <StatusText text={p.status} hushed={p.hushed} ink={p.ink} reduced={p.reduced} />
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.reciteWatch}
              onPress={p.onWatch}
              style={({ pressed }) => [styles.watch, { opacity: pressed ? 0.7 : 1 }]}
              testID="recite-watch"
            >
              <Icon name="play" color={p.ink} size={16} />
              <Text maxFontSizeMultiplier={STATUS_FONT_SCALE} numberOfLines={1} style={[styles.watchText, { color: p.ink }]}>
                {copy.reciteWatch}
              </Text>
            </Pressable>
          ) : (
            <AyahTrack ayat={p.ayat} ink={p.ink} accent={p.accent} onStep={p.onStep} />
          )}
          <Star
            listening={p.listening}
            reduced={p.reduced}
            accent={p.accent}
            busy={p.busy ?? false}
            label={p.listening ? copy.pause : p.finished ? copy.reciteAgain : copy.reciteStart}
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

/**
 * The status line. Two lines at most, shrinking a little before it is cut. A new line fades in over the old
 * (SwiftUI's content transition), unless motion is reduced.
 */
function StatusText({ text, hushed, ink, reduced }: { text: string; hushed?: boolean; ink: string; reduced: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    o.value = 0.15;
    o.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) });
  }, [text, reduced, o]);
  const fade = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={[styles.statusBox, fade]}>
      <Text
        accessibilityLiveRegion={hushed ? 'none' : 'polite'}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={STATUS_FONT_SCALE}
        style={[styles.statusText, { color: ink }]}
        testID="recite-status"
      >
        {text}
      </Text>
    </Animated.View>
  );
}

/**
 * One mark per ayah, in reading order. Numbered marks when they fit the dock; on a narrow phone with a long
 * passage, small beads; and one bar with the current ayah's mark on it when even those run out of room. Read out as one progress value rather than ten separate numbers.
 */
function AyahTrack({ ayat, ink, accent, onStep }: { ayat: DockAyah[]; ink: string; accent: string; onStep?: (by: 1 | -1) => void }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const compact = width > 0 && !marksFit(ayat.length, width);
  const bar = compact && !beadsFit(ayat.length, width);
  const done = ayat.filter((a) => a.state === 'done').length;
  const current = ayat.find((a) => a.state === 'current');
  return (
    <View
      onLayout={onLayout}
      style={[styles.ayat, { gap: bar ? 0 : compact ? BEAD_GAP : MARK_GAP }]}
      accessible
      accessibilityRole={onStep ? 'adjustable' : 'progressbar'}
      accessibilityLabel={onStep ? copy.reciteHowMuch : copy.reciteDockProgress(done, ayat.length)}
      accessibilityValue={onStep ? { text: copy.reciteSurahAyat(ayat.length) } : { min: 0, max: ayat.length, now: done }}
      accessibilityActions={onStep ? STEP_ACTIONS : undefined}
      onAccessibilityAction={onStep ? (e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1) : undefined}
      testID="recite-dock-ayat"
    >
      {bar ? (
        <>
          <View style={[styles.bar, { flex: done, backgroundColor: accent }]} />
          {current ? <AyahMark label={current.label} state="current" ink={ink} accent={accent} /> : null}
          <View testID="recite-dock-bar" style={[styles.bar, { flex: ayat.length - done - (current ? 1 : 0), backgroundColor: withAlpha(ink, 0.18) }]} />
        </>
      ) : ayat.map((a) =>
        compact ? (
          <AyahBead key={a.key} state={a.state} ink={ink} accent={accent} />
        ) : (
          <AyahMark key={a.key} label={a.label} state={a.state} ink={ink} accent={accent} />
        ),
      )}
    </View>
  );
}

const STEP_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

const AyahBead = memo(function AyahBead({ state, ink, accent }: { state: DockAyah['state']; ink: string; accent: string }) {
  return (
    <View
      testID="recite-dock-bead"
      style={[
        styles.bead,
        state === 'current' && styles.beadCurrent,
        {
          borderColor: state === 'todo' ? withAlpha(ink, 0.3) : accent,
          backgroundColor: state === 'done' ? accent : 'transparent',
        },
      ]}
    />
  );
});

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
      <Text
        allowFontScaling={false}
        style={[styles.markText, { color: done ? inkOn(accent) : state === 'current' ? accent : withAlpha(ink, 0.55) }]}
      >
        {label}
      </Text>
    </View>
  );
});

/** The star turns slowly while listening; it stands still otherwise and whenever motion is reduced. */
function Star({
  listening,
  reduced,
  accent,
  busy,
  label,
  onPress,
}: {
  listening: boolean;
  reduced: boolean;
  accent: string;
  busy: boolean;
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
      accessibilityState={{ selected: listening, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      hitSlop={6}
      testID="recite-star"
    >
      {/* A solid disc, not a second glass shape: glass laid over the dock's glass draws badly. */}
      <View style={[styles.star, { backgroundColor: accent, opacity: busy ? 0.45 : 1 }]}>
        <Animated.View style={spin}>
          <RubStar size={30} color={inkOn(accent)} />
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
  statusBox: { maxHeight: STATUS_H, justifyContent: 'center' },
  statusText: { maxHeight: STATUS_H, fontSize: 14, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
  aa: { fontSize: 15, fontWeight: '600' },
  bottom: { position: 'absolute', left: 14, right: 14, bottom: 0, alignItems: 'center', gap: 10 },
  peek: { justifyContent: 'center', paddingHorizontal: 18 },
  peekText: { fontSize: 14, fontWeight: '500' },
  dock: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 6 },
  ayat: { ...quranLtr, flex: 1, flexDirection: 'row-reverse', alignItems: 'center', height: DOCK_H },
  mark: { width: MARK, height: MARK, borderRadius: MARK / 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bead: { width: BEAD, height: BEAD, borderRadius: BEAD / 2, borderWidth: 1.5 },
  beadCurrent: { width: BEAD + 4, height: BEAD + 4, borderRadius: (BEAD + 4) / 2, borderWidth: 2 },
  bar: { height: 6, borderRadius: 3 },
  markText: { fontSize: 12, fontWeight: '600' },
  watch: { flex: 1, height: DOCK_H, flexDirection: 'row', alignItems: 'center', gap: 8 },
  watchText: { fontSize: 15, fontWeight: '600' },
  star: { width: STAR, height: STAR, borderRadius: STAR / 2, alignItems: 'center', justifyContent: 'center' },
});
