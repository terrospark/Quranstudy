import { StyleSheet, Text, View } from 'react-native';
import { useReadingStats } from '../../api/reading';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/sand/Card';

function Tile({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <Card style={styles.tile}>
      <View accessible accessibilityLabel={`${caption}: ${value}`}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.value, { color: j.ink }]}>
          {value}
        </Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.caption, { color: j.muted }]}>
          {caption}
        </Text>
      </View>
    </Card>
  );
}

/**
 * Points, time read and the share of the Qur’an completed (spec §6.4a). Quiet until the stats load:
 * the celebration never waits on them and never shows a made-up zero.
 */
export function ReadingTotals({ learnerId }: { learnerId: string | null }) {
  const { data } = useReadingStats(learnerId);
  if (!data) return null;
  return (
    <View style={styles.row}>
      <Tile value={data.points === null ? copy.noPoints : formatCompact(data.points)} caption={copy.statPoints} />
      <Tile value={formatDuration(data.seconds)} caption={copy.statTime} />
      <Tile value={formatPercent(data.ayatRead, TOTAL_AYAT)} caption={copy.statCompleted} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
  tile: { flex: 1, padding: 14 },
  value: { fontFamily: font.uiSemiBold, fontSize: 17 },
  caption: { fontFamily: font.ui, fontSize: 12, marginTop: 2 },
});
