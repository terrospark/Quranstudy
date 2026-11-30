import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { arcPath, clamp01 } from '../../ui/primitives/arc';

const SIZE = 44;
const STROKE = 3;

/**
 * The surah number in a round medallion whose rim fills as the surah is read.
 * Untouched surahs show a plain tinted disc; a finished surah gets a closed gold rim.
 */
export function SurahMedallion({ n, fraction }: { n: number; fraction: number }) {
  const j = useJariya();
  const v = clamp01(fraction);
  const done = v >= 1;
  const c = SIZE / 2;
  const r = c - STROKE / 2;
  return (
    <View testID="surah-number" style={[styles.disc, { backgroundColor: j.tintFill }]}>
      {v > 0 ? (
        <Svg testID="surah-progress" width={SIZE} height={SIZE} style={StyleSheet.absoluteFill} pointerEvents="none">
          {done ? null : <Path d={arcPath(c, c, r, 0, 360)} stroke={j.track} strokeWidth={STROKE} fill="none" />}
          <Path d={arcPath(c, c, r, 0, 360 * v)} stroke={done ? j.goldText : j.accent} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.num, { color: j.tintInk }]}>
        {n}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: font.uiSemiBold, fontSize: 15 },
});
