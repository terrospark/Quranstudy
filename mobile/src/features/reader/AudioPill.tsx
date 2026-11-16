import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { formatClock, useAudioClock } from '../../audio/clock';
import { useActiveLearnerId } from '../../api/queries';
import { useReadingStats } from '../../api/reading';
import { formatCompact } from '../../format';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/icons';
import { ProgressLine } from '../../ui/ProgressLine';
import { usePlayAction } from './usePlayAction';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  chapter: number;
  /** The first ayah on screen, or null; it picks where "from this ayah" starts. */
  visibleVerse: () => number | null;
  /** One round play button at the edge, while the reader scrolls the text down. */
  collapsed?: boolean;
}

/** The floating pill under the header: play and pause, how far through, the ayah's clock and the points. */
export function AudioPill({ chapter, visibleVerse, collapsed }: Props) {
  const j = useJariya();
  const { play, playing, loading, mine, index, total, disabled } = usePlayAction(chapter, visibleVerse);
  const clock = useAudioClock();
  const points = useReadingStats(useActiveLearnerId()).data?.points ?? null;
  const shown = mine ? clock : { positionMs: 0, durationMs: 0 };
  const label = loading ? 'Loading' : playing ? copy.pause : copy.play;
  const fraction = mine && index >= 0 && total > 0 ? (index + 1) / total : 0;

  if (collapsed) {
    return (
      <Glass kind="chrome" strength="bar" radius={26} style={styles.collapsed}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={play}
          style={[styles.collapsedPlay, { backgroundColor: j.buttonFill, opacity: disabled ? 0.5 : 1 }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={20} />
        </Pressable>
      </Glass>
    );
  }

  return (
    <Glass kind="chrome" strength="bar" radius={28} style={styles.pill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={play}
        style={[styles.play, { backgroundColor: j.buttonFill, opacity: disabled ? 0.5 : 1 }]}
      >
        <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} size={20} />
      </Pressable>
      <View style={styles.bar}>
        <ProgressLine value={fraction} marker />
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2} style={[styles.clock, { color: j.soft }]}>
        {`${formatClock(shown.positionMs)} / ${formatClock(shown.durationMs)}`}
      </Text>
      {points !== null && (
        <View accessible accessibilityLabel={`${formatCompact(points)}${copy.pointsSuffix}`} style={styles.points}>
          <Icon name="star" color={j.goldText} size={14} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pointsText, { color: j.ink }]}>
            {formatCompact(points)}
          </Text>
        </View>
      )}
    </Glass>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 8 },
  collapsed: { width: 52, height: 52 },
  collapsedPlay: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  bar: { flex: 1, minWidth: 24, paddingVertical: 12 },
  clock: { fontFamily: 'Inter-Regular', fontSize: 12 },
  points: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 },
  pointsText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
});
