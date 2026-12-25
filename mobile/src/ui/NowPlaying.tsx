import { usePathname } from 'expo-router';
import { router } from '../navigation/router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useChapters, useRecitation } from '../api/queries';
import { usePlayer } from '../audio/player';
import { copy } from '../copy';
import { readerWords } from '../features/reader/text/readerWords';
import { t } from '../i18n/store';
import { useReaderSettings } from '../features/reader/readerSettings';
import type { ReciterId } from '../api/types';
import { Icon } from './icons';
import { FADE_MS, springs } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { useA11y } from './a11y';
import { Glass } from './Glass';
import { ProgressLine } from './ProgressLine';
import { useLiquidGlass } from './native/liquidGlass';
import { useLayout } from './primitives/useLayout';
import { FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT, TAB_COUNT } from './tabs/tabItems';
import { capsuleWidth, useTabBarCollapse } from './tabs/tabBarCollapse';
import { MAX_FONT_SCALE } from '../theme/type';
import { space } from '../theme/scale';

const HEIGHT = 56;
const GAP = 8;
const SLIDE = 80;
const SIDE = 12;

/** True when a surah is loaded and its own reader is not the focused screen. */
export function nowPlayingVisible(player: { chapter: number | null }, focusedRoute: string): boolean {
  return player.chapter != null && focusedRoute !== `/reader/${player.chapter}`;
}

/**
 * Extra space tab screens leave under their content. Where Jariya draws the bar (see the tab
 * layout), its clearance plus the floating pill's; none under the system's Liquid Glass bar,
 * which insets the content itself, accessory included. Android draws edge to edge and its scroll
 * views do not inset themselves, so there the system navigation bar under the floating bar counts
 * too. For tab screens only: a screen pushed above the tabs has no bar to clear.
 */
export function useTabContentInset(): number {
  const loaded = usePlayer((s) => s.chapter != null);
  const { isTablet } = useLayout();
  const insets = useSafeAreaInsets();
  const systemBar = useLiquidGlass() && !isTablet;
  if (systemBar) return 0;
  const system = Platform.OS === 'android' ? insets.bottom : 0;
  return FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + system + (loaded ? HEIGHT + GAP : 0);
}

/** Content of the system's bottom accessory (Liquid Glass); the system draws and places it. */
export function NowPlayingAccessory({ reciterId }: { reciterId: ReciterId }) {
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

/** The floating pill, above Jariya's floating bar: wherever the system does not draw the bar. */
export function NowPlaying({ reciterId }: { reciterId: ReciterId }) {
  const pathname = usePathname();
  const chapter = usePlayer((s) => s.chapter);
  if (!nowPlayingVisible({ chapter }, pathname) || chapter == null) return null;
  return <Pill chapter={chapter} reciterId={reciterId} />;
}

/** `reciterId` is the reader's, so the recitation (cached by the reader that started it) gives the length. */
function Pill({ chapter, reciterId }: { chapter: number; reciterId: ReciterId }) {
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = reduceMotion ? withTiming(1, { duration: FADE_MS }) : withSpring(1, springs.snappy);
  }, [reduceMotion, shown]);
  // When the bar folds, the pill comes down beside it.
  const { margin, width } = useLayout();
  const { collapsed, progress } = useTabBarCollapse();
  const beside = margin + capsuleWidth(width - 2 * margin, TAB_COUNT) + GAP - SIDE;
  const enter = useAnimatedStyle(() => ({
    opacity: shown.value,
    marginStart: beside * progress.value,
    transform: [{ translateY: (reduceMotion ? 0 : (1 - shown.value) * SLIDE) + (FLOATING_BAR_HEIGHT + GAP) * progress.value }],
  }));
  const bottom = insets.bottom + GAP + FLOATING_BAR_GAP + FLOATING_BAR_HEIGHT;

  return (
    <Animated.View testID="now-playing" pointerEvents="box-none" style={[styles.wrap, { bottom }, enter]}>
      <Glass testID="now-playing-glass" kind="chrome" strength="bar" radius={HEIGHT / 2} style={styles.pill}>
        <PillContent chapter={chapter} reciterId={reciterId} compact={collapsed} />
      </Glass>
    </Animated.View>
  );
}

/** Surah, ayah, play/pause, stop and the progress line; `compact` keeps the surah, progress and play/pause. */
function PillContent({ chapter, reciterId, compact }: { chapter: number; reciterId: ReciterId; compact: boolean }) {
  const j = useJariya();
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
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const total = useRecitation(reciterId, chapter, reciterKind, reciterSource).data?.length ?? 0;
  const name = useChapters().data?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
  const ayah = verseKey ? Number(verseKey.split(':')[1]) : null;

  const open = () => router.push((ayah ? `/reader/${chapter}?verse=${ayah}` : `/reader/${chapter}`) as never);

  return (
    <>
      <Pressable
        testID="now-playing-body"
        accessibilityRole="button"
        accessibilityLabel={ayah ? readerWords('nowPlayingAyah', { name, n: ayah }) : readerWords('nowPlaying', { name })}
        onPress={open}
        style={styles.body}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.name, { color: j.ink }]}>
          {name}
        </Text>
        {ayah && !compact ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.ayah, { color: j.soft }]}>
            {t('ayahLabel', { n: ayah })}
          </Text>
        ) : null}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? copy.pause : copy.play} onPress={toggle} style={styles.button}>
        <Icon name={playing ? 'pause' : 'play'} color={j.ink} size={22} />
      </Pressable>
      {!compact && (
        <Pressable accessibilityRole="button" accessibilityLabel={readerWords('stopRecitation')} onPress={stop} style={styles.button}>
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

const row = { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: space.sm } as const;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: SIDE, right: SIDE },
  accessory: { ...row, flex: 1 },
  pill: { ...row, minHeight: HEIGHT },
  body: { flex: 1, minHeight: 44, justifyContent: 'center' },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  ayah: { fontFamily: 'Inter-Regular', fontSize: 12 },
  // Along the pill's bottom edge, inside its rounded ends; the height stays 56.
  progress: { position: 'absolute', left: 24, right: 24, bottom: 3 },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
