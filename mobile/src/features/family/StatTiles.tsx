import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { MAX_FONT_SCALE } from '../../theme/type';

export interface Stat {
  figure: string;
  label: string;
}

/** A row of stat tiles: a large figure over a short label, read out as one sentence. */
export function StatTiles({ stats }: { stats: Stat[] }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      {stats.map(({ figure, label }) => {
        return (
          <Glass key={label} radius={16} style={styles.tile}>
            <View testID="stat-tile" accessible accessibilityLabel={`${figure} ${label}`} style={styles.inner}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.figure, { color: j.ink }]}>
                {figure}
              </Text>
              <Text style={[styles.label, { color: j.soft }]}>{label}</Text>
            </View>
          </Glass>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1 },
  inner: { padding: 12, gap: 2 },
  figure: { fontFamily: 'Fraunces-SemiBold', fontSize: 22, fontVariant: ['tabular-nums'] },
  label: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
});
