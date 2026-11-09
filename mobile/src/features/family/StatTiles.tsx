import { StyleSheet, Text, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';

/** Splits "12 days flowing" into the figure and its label. */
const split = (s: string): [string, string] => {
  const i = s.indexOf(' ');
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
};

/** A row of stat tiles: a large figure over a short label, read out as one sentence. */
export function StatTiles({ stats }: { stats: string[] }) {
  const j = useJariya();
  return (
    <View style={styles.row}>
      {stats.map((s) => {
        const [figure, label] = split(s);
        return (
          <Glass key={s} radius={16} style={styles.tile}>
            <View testID="stat-tile" accessible accessibilityLabel={s} style={styles.inner}>
              <Text maxFontSizeMultiplier={1.3} style={[styles.figure, { color: j.ink }]}>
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
  figure: { fontFamily: 'Sora-SemiBold', fontSize: 22, fontVariant: ['tabular-nums'] },
  label: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
});
