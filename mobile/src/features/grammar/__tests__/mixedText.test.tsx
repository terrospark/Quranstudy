import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AR, NATURAL_LINE } from '../arabicFace';
import { MixedText } from '../MixedText';

const LRM = '\u200E';

describe('MixedText', () => {
  it('sets Arabic words in the lesson face, never in one that looks like the Mushaf', async () => {
    await render(<MixedText style={{ fontSize: 17, lineHeight: 25 }}>The word كِتَابٌ means a book.</MixedText>);
    const arabic = StyleSheet.flatten(screen.getByText('كِتَابٌ').props.style);
    expect(arabic.fontFamily).toBe(AR);
    expect(arabic.fontSize).toBeGreaterThan(17);
    expect(arabic.lineHeight).toBeGreaterThanOrEqual(arabic.fontSize * NATURAL_LINE.ScheherazadeNew);
  });

  it('keeps the English around it left to right', async () => {
    await render(<MixedText testID="line">كِتَابٌ: a book</MixedText>);
    const line = screen.getByTestId('line');
    expect(StyleSheet.flatten(line.props.style).writingDirection).toBe('ltr');
    expect(line.props.children[0]).toBe(LRM);
    expect(line.props.children[2]).toBe(`${LRM}: a book`);
  });

  it('leaves plain English at the height it was given', async () => {
    await render(<MixedText testID="line" style={{ fontSize: 17, lineHeight: 25 }}>A book.</MixedText>);
    expect(StyleSheet.flatten(screen.getByTestId('line').props.style).lineHeight).toBe(25);
  });
});
