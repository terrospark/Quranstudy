import { StyleSheet, type TextProps } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

export function SectionLabel({ children, style, ...props }: TextProps) {
  const j = useJariya();
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...props}
      style={[styles.section, { color: j.soft }, style]}
    >
      {children}
    </Text>
  );
}

export function EditorialHeading({ children, style, ...props }: TextProps) {
  const j = useJariya();
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...props}
      style={[styles.heading, { color: j.ink }, style]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: font.uiMedium, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase' },
  heading: { fontFamily: font.display, fontSize: 22 },
});
