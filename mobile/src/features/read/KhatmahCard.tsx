import { StyleSheet, View } from 'react-native';
import type { ReadingStats } from '../../api/types';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { KhatmahRing, useKhatmah } from '../progress/KhatmahRing';

const RING = 128;

function Tile({ value, caption }: { value: string; caption: string }) {
  const j = useJariya();
  return (
    <View accessible accessibilityLabel={`${caption}: ${value}`} style={[styles.tile, { backgroundColor: j.tintFill }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={1} adjustsFontSizeToFit style={[styles.value, { color: j.tintInk }]}>
        {value}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.soft }]}>
        {caption}
      </Text>
    </View>
  );
}

/**
 * The khatmah card on Read, as the prototype draws it: the juz ring, how much is read and left,
 * three tiles and the note that it is estimated. Only real stats: the caller shows it once they load.
 */
export function KhatmahCard({ stats }: { stats: ReadingStats }) {
  const j = useJariya();
  const k = useKhatmah(stats.chapters);
  return (
    <Card testID="khatmah-card" style={styles.card}>
      <View style={styles.top}>
        <KhatmahRing chapters={stats.chapters} size={RING} compact />
        <View style={styles.words}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.khatmahTitle}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
            {copy.khatmahRead(k.read)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.muted }]}>
            {copy.khatmahRemaining(k.remaining)}
          </Text>
        </View>
      </View>
      <View style={styles.tiles}>
        <Tile value={formatCompact(stats.ayatRead)} caption={copy.statAyat} />
        <Tile value={formatDuration(stats.seconds)} caption={copy.statTime} />
        <Tile value={formatPercent(stats.ayatRead, TOTAL_AYAT)} caption={copy.statCompleted} />
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.muted }]}>
        {copy.khatmahEstimate}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 16, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  words: { flex: 1, minWidth: 140, gap: 4 },
  title: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 22 },
  line: { fontFamily: typeTokens.ui, fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: 88, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  value: { fontFamily: typeTokens.display, fontSize: 20, lineHeight: 26 },
  caption: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  note: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16 },
});
