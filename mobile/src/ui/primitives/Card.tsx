import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useJariya } from '../../theme/theme';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; testID?: string };

export function Card({ children, style, testID }: Props) {
  const j = useJariya();
  return (
    <View
      testID={testID}
      style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
