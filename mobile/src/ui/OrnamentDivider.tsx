import { StyleSheet, View } from 'react-native';
import { EightPointStar } from '../features/grammar/EightPointStar';
import { withAlpha } from '../theme/contrast';
import { useJariya } from '../theme/theme';
import { space } from '../theme/scale';

/**
 * Illuminated-manuscript divider: fine gold hairlines flanking a Rub el Hizb eight-point star.
 * Purely decorative (hidden from VoiceOver / TalkBack).
 */
export function OrnamentDivider({ size = 14 }: { size?: number }) {
  const j = useJariya();
  const line = j.goldBadge ? withAlpha(j.goldBadge, 0.45) : j.outline;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      <View style={[styles.wing, { backgroundColor: line }]} />
      <EightPointStar size={size} color={j.gold} />
      <View style={[styles.wing, { backgroundColor: line }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingVertical: 4,
  },
  wing: {
    flex: 1,
    maxWidth: 96,
    height: StyleSheet.hairlineWidth,
  },
});
