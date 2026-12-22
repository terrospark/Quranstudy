import type { StyleProp, TextStyle } from 'react-native';
import type { Word } from '../../../api/types';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { MushafWordText } from '../../teacher/MushafAyah';
import { formatScriptText } from '../MushafLines';
import type { Script } from '../readerSettings';
import { arabicFace, wordText } from '../script';

interface Props {
  word: Word;
  script: Script;
  size: number;
  /** Line height as a multiple of the size. */
  line: number;
  color: string;
  style?: StyleProp<TextStyle>;
}

/**
 * One fetched Quran word as the chosen script shows it, for a sample inside a control. The control
 * speaks its own name, so the word itself is silent.
 */
export function SampleWord({ word, script, size, line, color, style }: Props) {
  if (script === 'uthmani') {
    return <MushafWordText word={word} size={size} line={line} color={color} maxScale={1.2} accessibilityLabel={null} style={style} />;
  }
  const { family } = arabicFace(script);
  return (
    <Text maxFontSizeMultiplier={1.2} style={[{ color, fontFamily: family, fontSize: size, lineHeight: size * line }, style]}>
      {formatScriptText(wordText(word, script), family)}
    </Text>
  );
}
