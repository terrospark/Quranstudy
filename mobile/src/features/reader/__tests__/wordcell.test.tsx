import { PixelRatio, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { Verse } from '../../../api/types';
import { wordGeometry } from '../geometry';
import { VerseTile } from '../VerseTile';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ verseKey: null, word: null, cursor: null, chapter: null })) };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (position: number) => ({
  position,
  charType: 'word',
  textUthmani: 'بِسْمِ',
  translation: { text: 'In (the) name', languageName: 'english' },
  transliteration: { text: 'bismi', languageName: 'english' },
  audioUrl: null,
  location: `1:1:${position}`,
});
const verse = { verseKey: '1:1', verseNumber: 1, words: [word(1)], translations: [] } as unknown as Verse;
const noop = () => undefined;

describe('word cell geometry (the iPhone overlap fix)', () => {
  it('a larger system text size enlarges the cell by the same explicit numbers', async () => {
    const spy = jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.3);
    try {
      await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} wird="none" fadeMs={0} onMarkDone={noop} />);
      const g = wordGeometry(1, 1.3);
      expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
      expect(StyleSheet.flatten(screen.getByText('In (the) name').props.style).fontSize).toBeCloseTo(12.5 * 1.3);
    } finally {
      spy.mockRestore();
    }
  });

  it.each([0.85, 1, 1.6])('has an explicit height at text size %s', async (scale) => {
    await render(<VerseTile verse={verse} fontScale={scale} showTranslation={false} wird="none" fadeMs={0} onMarkDone={noop} />);
    const g = wordGeometry(scale, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
    const arabic = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(arabic.height).toBeCloseTo(g.arabicLine);
    expect(screen.getByText('بِسْمِ').props.allowFontScaling).toBe(false);
    expect(screen.getByText('بِسْمِ').props.numberOfLines).toBe(1);
  });

  it('the gloss holds two lines and does not follow Dynamic Type', async () => {
    await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} wird="none" fadeMs={0} onMarkDone={noop} />);
    const gloss = screen.getByText('In (the) name');
    expect(gloss.props.numberOfLines).toBe(2);
    expect(gloss.props.maxFontSizeMultiplier).toBe(1);
    const g = wordGeometry(1, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(gloss.props.style).height).toBeCloseTo(g.glossLine * 2);
  });
});
