import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { useEasedProgress } from '../../ui/ProgressLine';
import { MAX_FONT_SCALE } from '../../theme/type';
import { usePlayAction } from './usePlayAction';
import { useNowPlayingMeta } from './useNowPlayingMeta';

interface Props {
  chapter: number;
  visibleVerse: () => number | null;
  collapsed?: boolean;
  onExpand?: () => void;
}

/** One raised-paper playback surface for the current ayah, reciter and playback controls. */
export function ReaderPlaybackBar({ chapter, visibleVerse, collapsed = false, onExpand }: Props) {
  const j = useJariya();
  const { play, playing, loading, disabled, error, retry, index, total } = usePlayAction(chapter, visibleVerse);
  const reciterName = useNowPlayingMeta(chapter).reciterName ?? 'Choose reciter';
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const shownVerse = verseKey ?? (visibleVerse() ? `${chapter}:${visibleVerse()}` : `${chapter}:—`);
  const fraction = index >= 0 && total > 0 ? (index + 1) / total : 0;
  const progress = useEasedProgress(fraction);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View testID="reader-playback-bar" style={[styles.bar, collapsed && styles.collapsed, { backgroundColor: j.card, borderColor: j.outline }]}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Playback progress"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
        style={[styles.track, { backgroundColor: j.ringTrack }]}
      >
        <Animated.View style={[styles.fill, { backgroundColor: j.accent }, fill]} />
      </View>
      <View style={[styles.controls, collapsed && styles.collapsedControls]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={loading ? 'Loading' : playing ? copy.pause : copy.play}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={play}
          style={[styles.button, { backgroundColor: j.buttonFill, opacity: disabled ? 0.5 : 1 }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={18} />
        </Pressable>
        <View style={styles.meta}>
          <Text numberOfLines={1} style={[styles.ayah, { color: j.ink }]}>{shownVerse}</Text>
          {!collapsed && !error && <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reciter: ${reciterName}`}
            onPress={() => router.push('/reader/reciter')}
            style={styles.reciter}
          >
            <Text numberOfLines={1} style={[styles.reciterText, { color: j.soft }]}>{reciterName}</Text>
          </Pressable>}
          {!collapsed && error && (
            <View style={styles.errorRow}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.reciterText, styles.errorText, { color: j.soft }]}>
                {copy.errorAudio}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={retry} style={styles.retry}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.retryText, { color: j.accent }]}>Retry</Text>
              </Pressable>
            </View>
          )}
        </View>
        {collapsed ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Show playback controls" onPress={onExpand} style={styles.button}>
            <Icon name="chevronUp" color={j.soft} size={18} />
          </Pressable>
        ) : <Pressable
          accessibilityRole="button"
          accessibilityLabel="Playback options"
          onPress={() => router.push('/reader/playback')}
          style={styles.button}
        >
          <Icon name="sound" color={j.soft} size={20} />
        </Pressable>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: 'hidden' },
  collapsed: { alignSelf: 'flex-end', width: 236 },
  track: { height: 2 },
  fill: { height: 2 },
  controls: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  collapsedControls: { minHeight: 50, gap: 4 },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1, minWidth: 0, gap: 2 },
  ayah: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  reciter: { minHeight: 44, justifyContent: 'center' },
  reciterText: { fontFamily: 'Inter-Regular', fontSize: 13 },
  errorRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  errorText: { flex: 1, minWidth: 0 },
  retry: { minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  retryText: { fontFamily: 'Inter-Medium', fontSize: 12 },
});
