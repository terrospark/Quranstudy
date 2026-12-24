import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { FinishLayer, useCardFinish } from './finish';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; testID?: string };

/** One radius and a hairline border, flat; glossy inside `GlossyCards`. Callers set their own padding. */
export function Card({ children, style, testID }: Props) {
  const j = useJariya();
  const finish = useCardFinish();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: j.card, borderColor: j.cardBorder },
        style,
      ]}
    >
      {finish ? <FinishLayer finish={finish} radius={shape.cardRadius} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: shape.cardRadius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
