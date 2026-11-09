import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useJariya } from '../theme/theme';
import { useGlassOn } from './a11y';

const INTENSITY = { bar: 60, card: 55, sheet: 80 } as const;

interface GlassProps {
  strength?: keyof typeof INTENSITY;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
}

export function Glass({ strength = 'card', radius = 20, style, children, testID }: GlassProps) {
  const j = useJariya();
  const glassOn = useGlassOn();
  const tint = j.dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight';

  const frame: ViewStyle = {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: j.glassEdge,
    // boxShadow (New Architecture) is drawn from the border box, so iOS does not
    // recompute the shadow from the BlurView's contents every frame.
    ...(j.glassShadow && {
      boxShadow: [{ offsetX: 0, offsetY: j.glassShadow.y, blurRadius: j.glassShadow.blur, color: j.glassShadow.color }],
    }),
  };

  if (!glassOn) {
    return (
      <View testID={testID} style={[frame, { backgroundColor: j.surface }, style]}>
        {children}
      </View>
    );
  }

  return (
    <View testID={testID} style={[frame, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius - 1, overflow: 'hidden' }]}>
        {/* Keyed by tint: iOS keeps a mounted blur's first material when the tint
            prop changes, which left glass white after switching to dark. */}
        <BlurView
          key={tint}
          testID={testID ? `${testID}-blur` : undefined}
          tint={tint}
          intensity={INTENSITY[strength]}
          style={StyleSheet.absoluteFill}
        />
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
          <Defs>
            <LinearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={j.glassTop} />
              <Stop offset="1" stopColor={j.glassBottom} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#glass)" />
        </Svg>
        <View
          pointerEvents="none"
          style={[styles.highlight, { backgroundColor: j.glassHighlight }]}
        />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  highlight: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
});
