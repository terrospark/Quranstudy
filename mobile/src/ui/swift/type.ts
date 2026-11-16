import { font } from '@expo/ui/swift-ui/modifiers';
import { PixelRatio } from 'react-native';
import { fontFamilyForAccessibility, MAX_FONT_SCALE, type as fontToken } from '../../theme/type';
import * as accessibility from '../a11y';

export type SwiftFontToken = keyof typeof fontToken;
const getBoldText = (accessibility as Partial<typeof accessibility>).getBoldText ?? (() => false);

/** A shared type token as a SwiftUI font modifier; always sized, so an unresolved family still reads. */
export function swiftFont(token: SwiftFontToken, size: number) {
  return font({
    family: fontFamilyForAccessibility(fontToken[token], getBoldText()) ?? fontToken[token],
    size: size * Math.min(PixelRatio.getFontScale(), MAX_FONT_SCALE),
  });
}
