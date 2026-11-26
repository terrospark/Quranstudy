import { forwardRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, Text as NativeText, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import * as accessibility from './a11y';
import { resolveFont } from '../theme/type';

const useBoldText = (accessibility as Partial<typeof accessibility>).useBoldText ?? (() => false);

/**
 * Turns a logical font family into what the platform draws: UI families become the system font
 * at a weight, bundled faces stay, and system Bold Text steps either up. A caller's own fontWeight wins.
 */
export function useResolvedFontStyle<S extends StyleProp<TextStyle>>(style: S, text?: string): S | [S, TextStyle] {
  const boldText = useBoldText();
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const resolved = resolveFont(flat?.fontFamily, boldText, text);
  if (resolved.fontFamily === flat?.fontFamily && !resolved.fontWeight) return style;
  // An undefined fontFamily selects the platform font.
  return [style, { fontFamily: resolved.fontFamily, fontWeight: flat?.fontWeight ?? resolved.fontWeight }];
}

/** The string pieces of a text's children, so the serif check sees the words. Nested elements check their own. */
function plainText(children: ReactNode): string | undefined {
  if (typeof children === 'string') return children;
  if (!Array.isArray(children)) return undefined;
  const pieces = children.filter((child): child is string => typeof child === 'string');
  return pieces.length ? pieces.join('') : undefined;
}

/** Line height is left alone: React Native already scales it with the system text size. */
export const AccessibleText = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function AccessibleText({ style, ...props }, ref) {
  return <NativeText {...props} ref={ref} style={useResolvedFontStyle(style, plainText(props.children))} />;
});
