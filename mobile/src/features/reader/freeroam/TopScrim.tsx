import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** A soft fade of the page colour under the status bar, so text never collides with the clock when the header is tucked. */
export function TopScrim({ colour, height }: { colour: string; height: number }) {
  return (
    <View pointerEvents="none" testID="freeroam-top-scrim" style={[styles.scrim, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colour} stopOpacity={0.96} />
            <Stop offset="0.6" stopColor={colour} stopOpacity={0.7} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#scrim)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ scrim: { position: 'absolute', top: 0, left: 0, right: 0 } });
