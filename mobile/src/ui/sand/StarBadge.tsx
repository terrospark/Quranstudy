import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import Svg, { Path } from 'react-native-svg';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

// Eight-pointed star: two squares, one turned 45 degrees, inside a 100 x 100 box.
const STAR =
  'M50 2L62 20 83 17 80 38 98 50 80 62 83 83 62 80 50 98 38 80 17 83 20 62 2 50 20 38 17 17 38 20Z';

export function StarBadge({ n, size = 40 }: { n: number; size?: number }) {
  const j = useJariya();
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Path d={STAR} fill={j.goldBadge} />
      </Svg>
      <Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={{ color: j.ink, fontFamily: font.uiSemiBold, fontSize: Math.round(size * 0.36) }}
      >
        {n}
      </Text>
    </View>
  );
}
