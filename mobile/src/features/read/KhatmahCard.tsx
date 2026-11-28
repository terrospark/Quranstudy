import { StyleSheet, View } from 'react-native';
import type { ReadingStats } from '../../api/types';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { KhatmahRing, useKhatmah, useRingColors } from '../progress/KhatmahRing';
import { KhatmahStrand } from '../progress/KhatmahStrand';
import { useStudyPrefs } from '../settings/studyPrefs';

/** The small ring's size: about a third of the old card's ring, beside the words. */
export const COMPACT_RING = 64;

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
 * The khatmah card on Read, kept small: a title line with the share of the Quran read, then the
 * 30 juz drawn the way the learner chose in Customise (a strand of beads read right to left like
 * the mushaf, a small ring, or a thin line). The stat tiles show only when asked for.
 */
export function KhatmahCard({ stats }: { stats: ReadingStats }) {
  const j = useJariya();
  const k = useKhatmah(stats.chapters);
  const colors = useRingColors();
  const style = useStudyPrefs((s) => s.khatmahStyle);
  const details = useStudyPrefs((s) => s.khatmahDetails);
  const percent = formatPercent(stats.ayatRead, TOTAL_AYAT);

  const words = (
    <View style={styles.words}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.khatmahTitle}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.percent, { color: j.goldText }]}>
          {percent}
        </Text>
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
        {copy.khatmahRead(k.read)} · {copy.khatmahRemaining(k.remaining)}
      </Text>
    </View>
  );

  return (
    <Card testID="khatmah-card" style={styles.card}>
      {style === 'ring' ? (
        <View style={styles.ringRow}>
          <KhatmahRing chapters={stats.chapters} size={COMPACT_RING} compact caption="" />
          {words}
        </View>
      ) : (
        <>
          {words}
          <KhatmahStrand juz={k.juz} variant={style} colors={colors} label={k.label} />
        </>
      )}
      {details ? (
        <>
          <View style={styles.tiles}>
            <Tile value={formatCompact(stats.ayatRead)} caption={copy.statAyat} />
            <Tile value={formatDuration(stats.seconds)} caption={copy.statTime} />
            <Tile value={percent} caption={copy.statCompleted} />
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.muted }]}>
            {copy.khatmahEstimate}
          </Text>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: typeTokens.display, fontSize: 16, lineHeight: 21 },
  percent: { fontFamily: typeTokens.uiSemiBold, fontSize: 13, lineHeight: 18 },
  line: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16 },
  tiles: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: 88, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  value: { fontFamily: typeTokens.display, fontSize: 17, lineHeight: 22 },
  caption: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  note: { fontFamily: typeTokens.ui, fontSize: 12, lineHeight: 16 },
});
