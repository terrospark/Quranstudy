import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { enamel, type Enamel } from '../../theme/enamel';
import { useJariya } from '../../theme/theme';
import { useDecorStrength, useGlassOn } from '../a11y';

const Finish = createContext<Enamel | null>(null);

/**
 * Gives every card inside it the enamel gloss. Only Today is wrapped, so the shared cards stay flat
 * everywhere else. The accessibility settings are read here once, not in each card: Reduce Glass,
 * Minimal, Reduce Transparency and Increase Contrast all turn the gloss off.
 */
export function GlossyCards({ children }: { children: ReactNode }) {
  const j = useJariya();
  const strength = useDecorStrength();
  const on = useGlassOn();
  const value = useMemo(() => (on ? enamel(j, strength) : null), [j, on, strength]);
  return <Finish.Provider value={value}>{children}</Finish.Provider>;
}

/** The gloss for a card drawn here, or null where cards are flat. */
export const useCardFinish = (): Enamel | null => useContext(Finish);

/** The gloss as a still drawing under a React Native card's content: no blur, so scrolling costs nothing. */
export function FinishLayer({ finish, radius }: { finish: Enamel; radius: number }) {
  return (
    <Svg
      testID="card-finish"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      width="100%"
      height="100%"
      style={StyleSheet.absoluteFill}
    >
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
      <Rect width="100%" height="100%" rx={radius} fill="url(#enamel-fill)" stroke="url(#enamel-rim)" strokeWidth={finish.rimWidth * 2} />
    </Svg>
  );
}
