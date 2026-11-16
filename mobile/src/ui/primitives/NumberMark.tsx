import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

export function NumberMark({ n, size = 28 }: { n: number; size?: number }) {
  const j = useJariya();
  return (
    <View
      testID="number-mark"
      style={[
        styles.mark,
        { width: size, height: size, borderColor: j.soft, borderRadius: size / 2 },
      ]}
    >
      <Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={{ color: j.soft, fontFamily: font.uiMedium, fontSize: Math.max(11, Math.round(size * 0.43)) }}
      >
        {n}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
