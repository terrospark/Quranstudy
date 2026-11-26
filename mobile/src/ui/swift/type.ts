import { font } from '@expo/ui/swift-ui/modifiers';
import { PixelRatio } from 'react-native';
import { MAX_FONT_SCALE, resolveFont, type as fontToken } from '../../theme/type';
import * as accessibility from '../a11y';

export type SwiftFontToken = keyof typeof fontToken;
const getBoldText = (accessibility as Partial<typeof accessibility>).getBoldText ?? (() => false);

const swiftWeight = { '400': 'regular', '500': 'medium', '600': 'semibold', '700': 'bold' } as const;

/**
 * A shared type token as a SwiftUI font modifier: UI tokens are the system font at a weight, reading tokens the bundled serif.
 * Pass `text` with a reading token unless it is a fixed English string; text the serif cannot draw uses the system font.
 */
export function swiftFont(token: SwiftFontToken, size: number, text?: string) {
  const scaled = size * Math.min(PixelRatio.getFontScale(), MAX_FONT_SCALE);
  const { fontFamily, fontWeight } = resolveFont(fontToken[token], getBoldText(), text);
  return fontFamily ? font({ family: fontFamily, size: scaled }) : font({ size: scaled, weight: swiftWeight[fontWeight ?? '400'] });
}
