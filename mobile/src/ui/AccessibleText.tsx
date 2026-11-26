import { forwardRef, type ComponentRef } from 'react';
import { StyleSheet, Text as NativeText, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import * as accessibility from './a11y';
import { resolveFont } from '../theme/type';

const useBoldText = (accessibility as Partial<typeof accessibility>).useBoldText ?? (() => false);

/**
 * Turns a logical font family into what the platform draws: UI families become the system font
 * at a weight, bundled faces stay, and system Bold Text steps either up. A caller's own fontWeight wins.
 */
export function useResolvedFontStyle<S extends StyleProp<TextStyle>>(style: S): S | [S, TextStyle] {
  const boldText = useBoldText();
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const resolved = resolveFont(flat?.fontFamily, boldText);
  if (resolved.fontFamily === flat?.fontFamily && !resolved.fontWeight) return style;
  // An undefined fontFamily selects the platform font.
  return [style, { fontFamily: resolved.fontFamily, fontWeight: flat?.fontWeight ?? resolved.fontWeight }];
}

/** Line height is left alone: React Native already scales it with the system text size. */
export const AccessibleText = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function AccessibleText({ style, ...props }, ref) {
  return <NativeText {...props} ref={ref} style={useResolvedFontStyle(style)} />;
});
