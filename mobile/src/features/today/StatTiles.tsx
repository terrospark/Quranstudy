import { StyleSheet, View } from 'react-native';
import { shape } from '../../theme/shape';
import { type as typeTokens } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { FinishLayer, useCardFinish } from '../../ui/primitives/finish';
import { statTiles } from './statTiles';
import type { TodayStats } from './useTodayCards';

/** Large text grows the tiles taller; it never widens them past a third of the row. */
const MAX_SCALE = 1.5;

/** The streak tile under the portion (see `statTiles`). */
export function StatTiles({ stats }: { stats: TodayStats }) {
  const j = useJariya();
  const finish = useCardFinish();
  return (
    <View testID="stat-tiles" style={styles.row}>
      {statTiles(stats).map((tile) => (
        <View
          key={tile.key}
          testID="stat-tile"
          accessible
          accessibilityLabel={`${tile.label}, ${tile.value}`}
          style={[styles.tile, { backgroundColor: j.card, borderColor: j.cardBorder }, finish ? styles.rimmed : null]}
        >
          {finish ? <FinishLayer finish={finish} radius={shape.tileRadius} /> : null}
          <Text
            testID="stat-tile-value"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={MAX_SCALE}
            style={[styles.value, { color: j.ink }]}
          >
            {tile.value}
          </Text>
          <Text testID="stat-tile-label" maxFontSizeMultiplier={MAX_SCALE} style={[styles.label, { color: j.muted }]}>
            {tile.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingHorizontal: 20 },
  tile: { flex: 1, minWidth: 0, borderWidth: StyleSheet.hairlineWidth, borderRadius: shape.tileRadius, overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 8, gap: 2, alignItems: 'center' },
  // The rim is the edge; a second line around it would thicken it.
  rimmed: { borderWidth: 0 },
  value: { fontFamily: typeTokens.display, fontSize: 20, lineHeight: 24 },
  label: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 15, textAlign: 'center' },
});
