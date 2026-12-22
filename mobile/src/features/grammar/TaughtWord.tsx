import { Platform } from 'react-native';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AR, arLine } from './arabicFace';
import type { Sign } from './content/notice';

export interface TaughtWordProps {
  /** Plain teaching Arabic, exactly as the lesson writes it. Never Quran text. */
  text: string;
  /** Font size before the reader's own text size is applied. */
  size: number;
  /** Which signs to draw large, by shape, place and colour. Absent or empty: the plain word. */
  signs?: readonly Sign[];
  color?: string;
  testID?: string;
  /** The largest the reader's text size may make it; as other lesson text when absent. */
  maxScale?: number;
}

// The browser cannot shrink a line to fit, so there a word that is too wide wraps instead.
const ONE_LINE = Platform.OS === 'web' ? {} : ({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } as const);

/**
 * A word shown large (ADR 0030), one whole for a screen reader. This is the plain word: the drawn
 * signs need baked outlines, and any word without an outline is shown like this.
 */
export function TaughtWord({ text, size, color, testID, maxScale = MAX_FONT_SCALE }: TaughtWordProps) {
  const j = useJariya();
  return (
    <Text
      testID={testID}
      accessibilityLabel={text}
      maxFontSizeMultiplier={maxScale}
      {...ONE_LINE}
      style={{ alignSelf: 'stretch', fontFamily: AR, fontSize: size, lineHeight: arLine(size), color: color ?? j.ink, textAlign: 'center', writingDirection: 'rtl' }}
    >
      {text}
    </Text>
  );
}
