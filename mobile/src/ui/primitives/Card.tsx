import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { FinishLayer, useCardFinish } from './finish';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; testID?: string };

/**
 * One radius and a hairline border, flat; glossy inside `GlossyCards`. Callers set their own padding.
 * A caller's own colour, border or radius wins over the gloss.
 */
export function Card({ children, style, testID }: Props) {
  const j = useJariya();
  const finish = useCardFinish();
  const own = StyleSheet.flatten(style) ?? {};
  const ownFill = own.backgroundColor !== undefined;
  const ownBorder = own.borderColor !== undefined || own.borderWidth !== undefined;
  const radius = typeof own.borderRadius === 'number' ? own.borderRadius : shape.cardRadius;
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: j.card, borderColor: j.cardBorder },
        // The rim is the glossy card's edge; a second line around it would thicken it.
        finish && !ownBorder ? styles.rimmed : null,
        style,
      ]}
    >
      {finish && !(ownFill && ownBorder) ? <FinishLayer finish={finish} radius={radius} fill={!ownFill} rim={!ownBorder} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: shape.cardRadius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  rimmed: { borderWidth: 0 },
});
