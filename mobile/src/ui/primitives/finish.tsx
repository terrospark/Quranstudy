import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { enamel, type Enamel } from '../../theme/enamel';
import { useJariya } from '../../theme/theme';
import { useDecorStrength, useGlassOn } from '../a11y';

const Finish = createContext<Enamel | null>(null);

/**
 * Gives every card inside it the enamel gloss: the whole app is wrapped in the mild one, and Today in
 * the full one inside it. The accessibility settings are read here once, not in each card: Reduce Glass,
 * Minimal, Reduce Transparency and Increase Contrast all turn the gloss off.
 */
export function GlossyCards({ mild = false, children }: { mild?: boolean; children: ReactNode }) {
  const j = useJariya();
  const strength = useDecorStrength();
  const on = useGlassOn();
  const value = useMemo(() => (on ? enamel(j, strength, mild) : null), [j, on, strength, mild]);
  return <Finish.Provider value={value}>{children}</Finish.Provider>;
}

/** The gloss for a card drawn here, or null where cards are flat. */
export const useCardFinish = (): Enamel | null => useContext(Finish);

/**
 * The gloss as a still drawing under a React Native card's content: no blur, so scrolling costs nothing.
 * A card that chose its own colour or border keeps it: pass `fill` or `rim` as false.
 */
export function FinishLayer({ finish, radius, fill = true, rim = true }: { finish: Enamel; radius: number; fill?: boolean; rim?: boolean }) {
  return (
    // The box does the filling: an Svg sized 100% straight inside a padded card is drawn short by the padding.
    <View testID="card-finish" pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="enamel-fill" x1="0" y1="0" x2="0" y2="1">
            {finish.fill.map((c, i) => (
              <Stop key={i} offset={i / (finish.fill.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
          <LinearGradient id="enamel-rim" x1="0" y1="0" x2="1" y2="1">
            {finish.rim.map((c, i) => (
              <Stop key={i} offset={i / (finish.rim.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        {/* The stroke straddles the edge and its outer half is cut off, so it needs no measuring. */}
        <Rect width="100%" height="100%" rx={radius} fill={fill ? 'url(#enamel-fill)' : 'none'} stroke={rim ? 'url(#enamel-rim)' : 'none'} strokeWidth={finish.rimWidth * 2} />
      </Svg>
    </View>
  );
}
