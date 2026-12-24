import { Platform, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AR, arLine } from './arabicFace';
import type { Sign } from './content/notice';
import { ABOVE, BELOW, EM, useOutlines, wordShape, type Vowel } from './wordShape';

export interface TaughtWordProps {
  /** Plain teaching Arabic, exactly as the lesson writes it. Never Quran text. */
  text: string;
  /** Font size before the reader's own text size is applied. */
  size: number;
  /** Which signs to draw, by shape, place and colour. Absent or empty: the plain word. */
  signs?: readonly Sign[];
  color?: string;
  testID?: string;
  /** The largest the reader's text size may make it; as other lesson text when absent. */
  maxScale?: number;
}

// The browser cannot shrink a line to fit, so there a word that is too wide wraps instead.
const ONE_LINE = Platform.OS === 'web' ? {} : ({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } as const);

const NONE: readonly Sign[] = [];
const COLOUR = { u: 'gold', i: 'teal', a: 'rose' } as const satisfies Record<Vowel, string>;

/**
 * A word shown large, with its signs (ADR 0030): a bead on the ending, a bar under al-, dots under the
 * feminine ending. It is drawn from the lesson font's own outlines (tools/words), so a bead sits on
 * the real mark on every phone. For a screen reader it is one plain word. A word too wide for its place
 * is drawn smaller, never cut. A text with no outline is set as ordinary text, without signs. Until
 * the outlines are read its place is kept at full height, so nothing below it moves.
 */
export function TaughtWord({ text, size, signs = NONE, color, testID, maxScale = MAX_FONT_SCALE }: TaughtWordProps) {
  const j = useJariya();
  const { fontScale } = useWindowDimensions();
  const outlines = useOutlines();
  const px = (size * Math.min(fontScale, maxScale)) / EM;
  if (outlines === 'wait') {
    return <View testID={testID} accessible accessibilityRole="text" accessibilityLabel={text} style={{ alignSelf: 'center', height: Math.ceil((ABOVE + BELOW) * px) }} />;
  }
  const shape = wordShape(text, signs);
  if (shape === null) {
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
  const { box, glyphs, seats, bar, dots } = shape;
  const [w, h] = [box.right - box.left, box.bottom - box.top];
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={{ alignSelf: 'center', width: Math.ceil(w * px), maxWidth: '100%', height: Math.ceil(h * px), flexShrink: 1 }}
    >
      <Svg width="100%" height="100%" viewBox={`${box.left} ${box.top} ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
        {bar ? <Rect testID="sign-al" x={bar.left} y={bar.top} width={bar.right - bar.left} height={bar.bottom - bar.top} rx={(bar.bottom - bar.top) / 2} fill={j.signs.teal.mark} /> : null}
        {seats.map((s, i) => {
          const ink = j.signs[COLOUR[s.vowel]];
          return <Path key={i} d={s.d} fill={ink.mark} stroke={ink.mark} strokeWidth={0.036 * EM} />;
        })}
        {/* The light part goes over every edge, so two beads read as one shape and no line crosses the mark. */}
        {seats.map((s, i) => (
          <Path key={i} testID={i === seats.length - 1 ? `sign-${s.vowel}` : 'sign-n'} d={s.d} fill={j.signs[COLOUR[s.vowel]].seat} />
        ))}
        {/* Placed by transform: the web build ignores x and y on a path, which piles the letters up. */}
        {glyphs.map((g, i) => (
          <Path key={i} testID="glyph" d={g.d} transform={g.scale === 1 ? `translate(${g.x} ${g.y})` : `translate(${g.x} ${g.y}) scale(${g.scale})`} fill={g.mark ? j.signs[COLOUR[g.mark]].mark : (color ?? j.ink)} />
        ))}
        {dots.map((d, i) => (
          <Circle key={i} testID={i === 0 ? 'sign-taa' : undefined} cx={d.x} cy={d.y} r={d.r} fill={j.signs.rose.mark} />
        ))}
      </Svg>
    </View>
  );
}
