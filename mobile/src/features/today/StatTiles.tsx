import { useId, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { copy } from '../../copy';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { withAlpha } from '../../theme/contrast';
import { streakGround } from '../../theme/lacquer';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useGlassOn } from '../../ui/a11y';
import { StreakBand } from './StreakBand';
import { statTiles } from './statTiles';
import { streakBand } from './streakBand';
import type { TodayStats } from './useTodayCards';

/** Large text grows the card taller; past this the band goes under the number. */
const MAX_SCALE = 1.5;
const STACK_AT = 1.4;

/** The streak under the portion (see `statTiles`): the number, and its days as a woven gold band. */
export function StatTiles({ stats, width }: { stats: TodayStats; width?: number }) {
  return (
    <View testID="stat-tiles" style={width === undefined ? styles.pad : { width }}>
      {statTiles(stats).map((tile) => (
        <StreakCard key={tile.key} stats={stats} label={tile.label} value={tile.value} />
      ))}
    </View>
  );
}

function StreakCard({ stats, label, value }: { stats: TodayStats; label: string; value: string }) {
  const j = useJariya();
  const glossy = useGlassOn() && !j.highContrast;
  const { width, fontScale } = useWindowDimensions();
  const [band, setBand] = useState(0);
  const small = width < 340;
  const stacked = fontScale > STACK_AT;
  const wide = stats.streak > 99;
  const rtl = isRtl(useLanguageCode());
  const best = `${copy.journeyLongestStreak} ${stats.longest}`;
  return (
    <View
      testID="stat-tile"
      accessible
      accessibilityLabel={`${label}, ${value}. ${best}`}
      style={[
        styles.card,
        stacked && styles.stacked,
        { direction: rtl ? 'rtl' : 'ltr', backgroundColor: j.card, borderColor: glossy ? withAlpha(j.gold, j.dark ? 0.5 : 0.62) : j.cardBorder },
      ]}
    >
      {glossy ? <Ground /> : null}
      <View style={[styles.number, !stacked && { width: small ? (wide ? 70 : 54) : wide ? 88 : 64 }]}>
        <Text
          testID="stat-tile-value"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={MAX_SCALE}
          style={[styles.value, small && styles.valueSmall, { color: j.ink }]}
        >
          {String(stats.streak)}
        </Text>
        <Text testID="stat-tile-unit" maxFontSizeMultiplier={MAX_SCALE} style={[styles.unit, { color: j.soft }]}>
          {copy.daysUnit(stats.streak)}
        </Text>
      </View>
      <View style={[styles.days, stacked && styles.daysStacked]} onLayout={(e) => setBand(Math.floor(e.nativeEvent.layout.width))}>
        {band > 0 ? <StreakBand links={streakBand({ current: stats.streak, ...stats.band })} width={band} rtl={rtl} /> : <View style={styles.bandSpace} />}
        <View style={styles.words}>
          <Text testID="stat-tile-label" maxFontSizeMultiplier={MAX_SCALE} style={[styles.label, { color: j.soft }]}>
            {label}
          </Text>
          <Text testID="stat-tile-best" maxFontSizeMultiplier={MAX_SCALE} style={[styles.best, { color: j.soft }]}>
            {best}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** The card's ground (see `streakGround`), as a still drawing. */
function Ground() {
  const j = useJariya();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const stops = streakGround(j);
  return (
    <View testID="streak-ground" pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.ground}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={id} x1="0.3" y1="0" x2="0.6" y2="1">
            <Stop offset={0} stopColor={stops[0]} />
            <Stop offset={0.45} stopColor={stops[1]} />
            <Stop offset={0.9} stopColor={stops[2]} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: shape.tileRadius, overflow: 'hidden', paddingVertical: 12, paddingHorizontal: 14 },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  ground: { ...StyleSheet.absoluteFill },
  number: { alignItems: 'center' },
  value: { fontFamily: typeTokens.display, fontSize: 42, lineHeight: 46, letterSpacing: -1 },
  valueSmall: { fontSize: 36, lineHeight: 40 },
  unit: { fontFamily: typeTokens.uiSemiBold, fontSize: 13, lineHeight: 17 },
  days: { flex: 1, minWidth: 0 },
  daysStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  bandSpace: { height: 34 },
  words: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10, marginTop: 7 },
  label: { fontFamily: typeTokens.uiSemiBold, fontSize: 12.5, lineHeight: 17 },
  best: { fontFamily: typeTokens.ui, fontSize: 12.5, lineHeight: 17 },
});
