import type { ComponentProps } from 'react';
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';

const ARABIC_RUN = /([؀-ۿݐ-ݿ]+(?:[ ][؀-ۿݐ-ݿ]+)*)/;
const ARABIC_TEST = /[؀-ۿݐ-ݿ]/;

type Props = Omit<ComponentProps<typeof Text>, 'style'> & { style?: StyleProp<TextStyle> };

/**
 * English copy with Arabic words inside it (an explanation, a prompt, a rule). The sentence reads
 * left to right even when it starts with Arabic, so its punctuation stays where it belongs, and
 * each Arabic run is set in AmiriQuran with room above and below for its marks.
 */
export function MixedText({ style, children, ...rest }: Props) {
  const flat = StyleSheet.flatten(style) ?? {};
  const text = typeof children === 'string' ? children : null;
  if (text === null || !ARABIC_TEST.test(text)) {
    return (
      <Text {...rest} style={[flat, styles.ltr]}>
        {children}
      </Text>
    );
  }
  const size = (typeof flat.fontSize === 'number' ? flat.fontSize : 17) + 2;
  const lineHeight = Math.max(typeof flat.lineHeight === 'number' ? flat.lineHeight : 0, Math.ceil(size * 1.9));
  return (
    <Text {...rest} style={[flat, styles.ltr, { lineHeight }]}>
      {text.split(ARABIC_RUN).map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} {...arabicA11y} style={[styles.arabic, { fontSize: size, color: flat.color }]}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  ltr: { writingDirection: 'ltr' },
  arabic: { fontFamily: 'AmiriQuran' },
});
