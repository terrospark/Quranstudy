import { forwardRef, type ComponentRef } from 'react';
import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';
import * as accessibility from './a11y';
import { fontFamilyForAccessibility } from '../theme/type';

const useBoldText = (accessibility as Partial<typeof accessibility>).useBoldText ?? (() => false);

/**
 * Applies the system Bold Text preference to bundled Latin UI/reading fonts.
 * Line height is left alone: React Native already scales it with the system text size.
 */
export const AccessibleText = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function AccessibleText({ style, ...props }, ref) {
  const boldText = useBoldText();
  const family = StyleSheet.flatten(style)?.fontFamily;
  const fontFamily = fontFamilyForAccessibility(family, boldText);
  return <NativeText {...props} ref={ref} style={fontFamily !== family ? [style, { fontFamily }] : style} />;
});
