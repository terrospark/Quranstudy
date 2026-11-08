import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { DayBand } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';

const HEIGHT = 420;

/** The time-of-day tint: a radial glow from the top of the screen fading into the background. */
export function Sky({ band }: { band: DayBand }) {
  const j = useJariya();
  return (
    <View testID="today-sky" pointerEvents="none" style={styles.sky}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="sky" cx="50%" cy="0%" rx="90%" ry="100%" fx="50%" fy="0%">
            <Stop offset="0" stopColor={j.sky[band]} />
            <Stop offset="1" stopColor={j.bg} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sky)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
});
