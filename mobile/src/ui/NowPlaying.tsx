import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useChapters, useRecitation } from '../api/queries';
import { usePlayer } from '../audio/player';
import { Icon } from './icons';
import { useTabBar } from '../state/tabBar';
import { FADE_MS, springs } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { useA11y } from './a11y';
import { Glass } from './Glass';
import { ProgressLine } from './ProgressLine';
import { BAR_FLOAT, barRow } from './sand/tabBarLayout';
import { useLayout } from './sand/useLayout';

const HEIGHT = 56;
const GAP = 8;
const SLIDE = 80;

/** True when a surah is loaded and its own reader is not the focused screen. */
export function nowPlayingVisible(player: { chapter: number | null }, focusedRoute: string): boolean {
  return player.chapter != null && focusedRoute !== `/reader/${player.chapter}`;
}

/** Extra space tab screens leave under their content so the pill never covers it. */
export function useNowPlayingInset(): number {
  return usePlayer((s) => s.chapter != null) ? HEIGHT + GAP : 0;
}

/** The "now playing" glass pill that sits above the tab bar. */
export function NowPlaying({ reciterId }: { reciterId: number }) {
  const pathname = usePathname();
  const chapter = usePlayer((s) => s.chapter);
  if (!nowPlayingVisible({ chapter }, pathname) || chapter == null) return null;
  return <Pill chapter={chapter} reciterId={reciterId} />;
}

/** `reciterId` is the reader's, so the recitation (cached by the reader that started it) gives the length. */
function Pill({ chapter, reciterId }: { chapter: number; reciterId: number }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const tucked = useTabBar((s) => s.tucked);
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

  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = reduceMotion ? withTiming(1, { duration: FADE_MS }) : withSpring(1, springs.snappy);
  }, [reduceMotion, shown]);
  const enter = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - shown.value) * SLIDE }],
  }));

  // Follows the tab bar's tuck with the same spring (TabBar), or snaps under Reduce Motion.
  const tuck = useSharedValue(tucked ? 1 : 0);
  useEffect(() => {
    tuck.value = reduceMotion ? (tucked ? 1 : 0) : withSpring(tucked ? 1 : 0, springs.snappy);
  }, [tucked, reduceMotion, tuck]);
  const base = insets.bottom + BAR_FLOAT + GAP;
  // The tab bar row's real height, open and tucked (src/ui/sand/tabBarLayout.ts).
  const { width } = useLayout();
  const openH = barRow(width, false).height;
  const tuckedH = barRow(width, true).height;
  const lift = useAnimatedStyle(() => ({
    bottom: base + openH + (tuckedH - openH) * tuck.value,
  }));
  const open = () => router.push((ayah ? `/reader/${chapter}?verse=${ayah}` : `/reader/${chapter}`) as never);

  return (
    <Animated.View testID="now-playing" pointerEvents="box-none" style={[styles.wrap, lift, enter]}>
      <Glass testID="now-playing-glass" kind="chrome" strength="bar" radius={HEIGHT / 2} style={styles.pill}>
        <Pressable
          testID="now-playing-body"
          accessibilityRole="button"
          accessibilityLabel={`Now playing ${name}${ayah ? `, ayah ${ayah}` : ''}. Open reader`}
          onPress={open}
          style={styles.body}
        >
          <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.name, { color: j.ink }]}>
            {name}
          </Text>
          {ayah ? (
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.ayah, { color: j.soft }]}>
              {`Ayah ${ayah}`}
            </Text>
          ) : null}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={toggle} style={styles.button}>
          <Icon name={playing ? 'pause' : 'play'} color={j.ink} size={22} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop recitation" onPress={stop} style={styles.button}>
          <Icon name="close" color={j.soft} size={20} />
        </Pressable>
        {index >= 0 && total > 0 && (
          <View pointerEvents="none" style={styles.progress}>
            <ProgressLine value={(index + 1) / total} />
          </View>
        )}
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: BAR_FLOAT, right: BAR_FLOAT },
  pill: { minHeight: HEIGHT, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6 },
  body: { flex: 1, minHeight: 44, justifyContent: 'center' },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  ayah: { fontFamily: 'Inter-Regular', fontSize: 12 },
  // Along the pill's bottom edge, inside its rounded ends; the height stays 56.
  progress: { position: 'absolute', left: 24, right: 24, bottom: 3 },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
