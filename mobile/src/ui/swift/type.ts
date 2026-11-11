import { font } from '@expo/ui/swift-ui/modifiers';
import { type as fontToken } from '../../theme/type';

export type SwiftFontToken = keyof typeof fontToken;

/** A Sand type token as a SwiftUI font modifier; always sized, so an unresolved family still reads. */
export function swiftFont(token: SwiftFontToken, size: number) {
  return font({ family: fontToken[token], size });
}
