import { router, usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useChapters, useRecitation, useReciters } from '../api/queries';
import { usePlayer } from '../audio/player';
import { useLearner } from '../state/learner';
import { usePlayback } from '../state/playback';
import { Icon } from './icons';
import { FADE_MS, springs } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { useA11y } from './a11y';
import { Glass } from './Glass';
import { ProgressLine } from './ProgressLine';
import { liquidGlassAvailable } from './native/liquidGlass';
import { useLayout } from './primitives/useLayout';
import { TABLET_BAR_GAP, TABLET_BAR_HEIGHT } from './tabs/tabItems';
import { MAX_FONT_SCALE, type } from '../theme/type';

const HEIGHT = 56;
const GAP = 8;
const SLIDE = 80;
const SIDE = 12;
/** Where the system tab bar's top edge is, above the safe area, when it is the stock one. */
const FALLBACK_BAR = Platform.select({ ios: 49, android: 80, default: 56 });

/** True when a surah is loaded and its own reader is not the focused screen. */
export function nowPlayingVisible(player: { chapter: number | null }, focusedRoute: string): boolean {
  return player.chapter != null && focusedRoute !== `/reader/${player.chapter}`;
}

/**
 * Extra space tab screens leave under their content. On a tablet Jariya draws the bar, so
 * its clearance plus the floating pill's; on a phone only the pill's, and none when the
 * system accessory insets the content itself.
 */
export function useTabContentInset(): number {
  const loaded = usePlayer((s) => s.chapter != null);
  const { isTablet } = useLayout();
  if (isTablet) return TABLET_BAR_HEIGHT + TABLET_BAR_GAP + (loaded ? HEIGHT + GAP : 0);
  return !liquidGlassAvailable() && loaded ? HEIGHT + GAP : 0;
}

/** Content of the system's bottom accessory (Liquid Glass); the system draws and places it. */
export function NowPlayingAccessory({ reciterId }: { reciterId: number }) {
  const pathname = usePathname();
  const chapter = usePlayer((s) => s.chapter);
  const placement = NativeTabs.BottomAccessory.usePlacement();
  if (!nowPlayingVisible({ chapter }, pathname) || chapter == null) return null;
  return (
    <View testID="now-playing-accessory" style={styles.accessory}>
      <PillContent chapter={chapter} reciterId={reciterId} compact={placement === 'inline'} />
    </View>
  );
}

/** The floating pill: tablets (above Jariya's bar) and devices without Liquid Glass. */
export function NowPlaying({ reciterId }: { reciterId: number }) {
  const pathname = usePathname();
  const chapter = usePlayer((s) => s.chapter);
  if (!nowPlayingVisible({ chapter }, pathname) || chapter == null) return null;
  return <Pill chapter={chapter} reciterId={reciterId} />;
}

/** `reciterId` is the reader's, so the recitation (cached by the reader that started it) gives the length. */
function Pill({ chapter, reciterId }: { chapter: number; reciterId: number }) {
  const insets = useSafeAreaInsets();
  const { isTablet } = useLayout();
  const { reduceMotion } = useA11y();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = reduceMotion ? withTiming(1, { duration: FADE_MS }) : withSpring(1, springs.snappy);
  }, [reduceMotion, shown]);
  const enter = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - shown.value) * SLIDE }],
  }));
  const bottom = insets.bottom + GAP + (isTablet ? TABLET_BAR_GAP + TABLET_BAR_HEIGHT : FALLBACK_BAR);

  return (
    <Animated.View testID="now-playing" pointerEvents="box-none" style={[styles.wrap, { bottom }, enter]}>
      <Glass testID="now-playing-glass" kind="chrome" strength="bar" radius={HEIGHT / 2} style={styles.pill}>
        <PillContent chapter={chapter} reciterId={reciterId} compact={false} />
      </Glass>
    </Animated.View>
  );
}

/** Surah, reciter, ayah, play/pause, speed and the progress line. */
function PillContent({ chapter, reciterId, compact }: { chapter: number; reciterId: number; compact: boolean }) {
  const j = useJariya();
  const activeLearnerId = useLearner((s) => s.learnerId);
  const { verseKey, playing, index, toggle, stop } = usePlayer(
    useShallow((s) => ({
      verseKey: s.verseKey,
      playing: s.playing,
      index: s.cursor ? s.cursor.index : -1,
      toggle: s.toggle,
      stop: s.stop,
    })),
  );
  // A reciter change stops the recitation, so the current reciter's list is the one playing.
  const total = useRecitation(reciterId, chapter).data?.length ?? 0;
  const name = useChapters().data?.find((c) => c.id === chapter)?.nameSimple ?? `Surah ${chapter}`;
  const ayah = verseKey ? Number(verseKey.split(':')[1]) : null;
  const reciters = typeof useReciters === 'function' ? useReciters()?.data ?? [] : [];
  const reciterName = reciters.find((r) => r.id === reciterId)?.name ?? null;

  const currentRate = usePlayback((s) => s.prefsFor(activeLearnerId ?? 'default').rate);
  const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
  const cycleRate = () => {
    const nextIdx = (RATES.indexOf(currentRate as never) + 1) % RATES.length;
    const nextRate = RATES[nextIdx];
    usePlayback.getState().setPrefs(activeLearnerId ?? 'default', { rate: nextRate });
  };

  const open = () => router.push((ayah ? `/reader/${chapter}?verse=${ayah}` : `/reader/${chapter}`) as never);

  const subLine = [ayah ? `Ayah ${ayah}` : null, reciterName].filter(Boolean).join(' · ');

  return (
    <>
      <Pressable
        testID="now-playing-body"
        accessibilityRole="button"
        accessibilityLabel={`Now playing ${name}${ayah ? `, ayah ${ayah}` : ''}${reciterName ? `, ${reciterName}` : ''}. Open reader`}
        onPress={open}
        style={styles.body}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.name, { color: j.ink }]}>
          {name}
        </Text>
        {subLine.length > 0 && !compact ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} style={[styles.ayah, { color: j.soft }]}>
            {subLine}
          </Text>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Speed ${currentRate}x`}
        onPress={cycleRate}
        style={styles.rateButton}
      >
        <Text style={[styles.rateText, { color: j.ink }]}>{`${currentRate}x`}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={toggle} style={styles.button}>
        <Icon name={playing ? 'pause' : 'play'} color={j.ink} size={22} />
      </Pressable>
      {!compact && (
        <Pressable accessibilityRole="button" accessibilityLabel="Stop recitation" onPress={stop} style={styles.button}>
          <Icon name="close" color={j.soft} size={20} />
        </Pressable>
      )}
      {index >= 0 && total > 0 && (
        <View pointerEvents="none" style={styles.progress}>
          <ProgressLine value={(index + 1) / total} />
        </View>
      )}
    </>
  );
}

const row = { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6 } as const;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: SIDE, right: SIDE },
  accessory: { ...row, flex: 1 },
  pill: { ...row, minHeight: HEIGHT },
  body: { flex: 1, minHeight: 44, justifyContent: 'center' },
  name: { fontFamily: type.uiSemiBold, fontSize: 15 },
  ayah: { fontFamily: type.ui, fontSize: 12 },
  rateButton: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  rateText: { fontFamily: type.uiSemiBold, fontSize: 13 },
  // Along the pill's bottom edge, inside its rounded ends; the height stays 56.
  progress: { position: 'absolute', left: 24, right: 24, bottom: 3 },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
