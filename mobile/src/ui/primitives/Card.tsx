import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useJariya } from '../../theme/theme';

type Props = { children?: ReactNode; style?: StyleProp<ViewStyle>; testID?: string };

export function Card({ children, style, testID }: Props) {
  const j = useJariya();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: j.card, borderColor: j.cardBorder },
        !j.dark && styles.lightShadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  lightShadow: {
    shadowColor: '#13221C',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
});
