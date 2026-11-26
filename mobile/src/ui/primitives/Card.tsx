import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; testID?: string };

/** Flat card: one radius, a hairline border, no shadow. Callers set their own padding. */
export function Card({ children, style, testID }: Props) {
  const j = useJariya();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: j.card, borderColor: j.cardBorder },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: shape.cardRadius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
