import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { withAlpha } from '../theme/contrast';
import { useLook } from '../theme/look';
import type { GlassLevel } from '../theme/settings';
import { useJariya } from '../theme/theme';
import { useGlassOn } from './a11y';
import { useLiquidGlass } from './native/liquidGlass';

const INTENSITY = { bar: 60, card: 55, sheet: 80 } as const;

/** Blur for a strength at the user's Glass level: Immersive frosts deeper, up to the 100 cap. */
export function blurIntensity(strength: keyof typeof INTENSITY, glass: GlassLevel): number {
  return glass === 'immersive' ? Math.min(100, Math.round(INTENSITY[strength] * 1.3)) : INTENSITY[strength];
}
/**
 * A little of the page shows through. No lower: at 0.96 Night & Gold dark drops the inactive tab
 * label under 4.5:1 over a white backdrop; 0.97 passes in every theme (glass.test.tsx).
 */
export const ANDROID_CHROME_ALPHA = 0.97;

interface GlassProps {
  /**
   * 'card' (default) paints a solid surface: a live blur inside a scroll view
   * re-samples what is behind it every frame. 'chrome' is for the few fixed bars
   * that float over scrolling content (tab bar, now playing, collapsed title, pill bar).
   */
  kind?: 'card' | 'chrome';
  strength?: keyof typeof INTENSITY;
  /**
   * Chrome only: lays the surface colour at this opacity under the controls, so their icons and
   * labels stay readable over busy text (Liquid Glass alone is nearly clear). Off by default.
   */
  backing?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
}

function useFrame(radius: number): ViewStyle {
  const j = useJariya();
  return {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: j.glassEdge,
    // boxShadow (New Architecture) is drawn from the border box, so iOS does not
    // recompute the shadow from the BlurView's contents every frame.
    ...(j.glassShadow && {
      boxShadow: [{ offsetX: 0, offsetY: j.glassShadow.y, blurRadius: j.glassShadow.blur, color: j.glassShadow.color }],
    }),
  };
}

export function Glass({ kind = 'card', ...props }: GlassProps) {
  return kind === 'chrome' ? <ChromeGlass {...props} /> : <SolidCard {...props} />;
}

type Rest = Omit<GlassProps, 'kind'>;

/** Content cards are flat: glass belongs to the bars that float over content, not to content. */
function SolidCard({ radius = 20, style, children, testID }: Rest) {
  const j = useJariya();
  return (
    <View testID={testID} style={[{ borderRadius: radius, borderWidth: 1, borderColor: j.cardBorder, backgroundColor: j.card }, style]}>
      {children}
    </View>
  );
}

/** Where glass is off or unsupported, a floating bar keeps its edge and shadow on a solid surface. */
function SolidChrome({ radius = 20, style, children, testID }: Rest) {
  const j = useJariya();
  const frame = useFrame(radius);
  return (
    <View testID={testID} style={[frame, { backgroundColor: j.surface }, style]}>
      {children}
    </View>
  );
}

function ChromeGlass({ strength = 'card', radius = 20, backing, style, children, testID }: Rest) {
  const j = useJariya();
  const glassOn = useGlassOn();
  const glass = useLook('glass');
  const liquid = useLiquidGlass();
  const tint = j.dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight';
  const frame = useFrame(radius);

  if (!glassOn) return <SolidChrome radius={radius} style={style} testID={testID}>{children}</SolidChrome>;

  // A live BlurView re-samples the backdrop every frame and is very expensive on Android,
  // especially over scrolling Mushaf text. There the bar is a translucent card with the same
  // edge and shadow, and no blur; iOS keeps its glass.
  if (Platform.OS !== 'ios') {
    return (
      <View testID={testID} style={[frame, { backgroundColor: withAlpha(j.card, ANDROID_CHROME_ALPHA) }, style]}>
        {children}
      </View>
    );
  }

  if (liquid) {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle="regular"
        colorScheme={j.dark ? 'dark' : 'light'}
        style={[frame, style]}
      >
        {backing ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius - 1, backgroundColor: withAlpha(j.card, backing) }]} /> : null}
        {children}
      </GlassView>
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
          intensity={blurIntensity(strength, glass)}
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
        {backing ? <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(j.card, backing) }]} /> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  highlight: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
});
