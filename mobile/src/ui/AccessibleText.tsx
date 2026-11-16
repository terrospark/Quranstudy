import { forwardRef, type ComponentRef } from 'react';
import { PixelRatio, StyleSheet, Text as NativeText, type TextProps } from 'react-native';
import * as accessibility from './a11y';
import { fontFamilyForAccessibility } from '../theme/type';

const useBoldText = (accessibility as Partial<typeof accessibility>).useBoldText ?? (() => false);

/** Applies the system Bold Text preference to bundled Latin UI/reading fonts. */
export const AccessibleText = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function AccessibleText({ style, ...props }, ref) {
  const boldText = useBoldText();
  const flattened = StyleSheet.flatten(style);
  const family = flattened?.fontFamily;
  const fontFamily = fontFamilyForAccessibility(family, boldText);
  const maxMultiplier = props.maxFontSizeMultiplier ?? 0;
  const systemScale = props.allowFontScaling === false ? 1 : PixelRatio.getFontScale();
  const lineScale = maxMultiplier > 0 ? Math.min(systemScale, maxMultiplier) : systemScale;
  const lineHeight = flattened?.lineHeight;
  const dynamicStyle = {
    ...(fontFamily !== family ? { fontFamily } : {}),
    ...(typeof lineHeight === 'number' && lineScale !== 1 ? { lineHeight: lineHeight * lineScale } : {}),
  };
  const resolvedStyle = Object.keys(dynamicStyle).length > 0 ? [style, dynamicStyle] : style;
  return <NativeText {...props} ref={ref} style={resolvedStyle} />;
});
