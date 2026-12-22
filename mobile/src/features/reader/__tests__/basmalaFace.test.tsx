import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { BASMALA_QCF_GLYPHS, MushafSurahPanel } from '../MushafPager';
import { getMushafStyle } from '../mushafStyles';

let mockLoaded = false;
jest.mock('../qcfFont', () => ({
  ...jest.requireActual('../qcfFont'),
  useQcfPageFont: (page: number, enabled: boolean) => (enabled && mockLoaded ? `QCF2P00${page}` : null),
}));
let mockArrived = true;
// Placeholder words standing for what Quran Foundation returns for 1:1, never typed Quran.
const mockBasmala = {
  verseKey: '1:1',
  textUthmani: 'spoken-1:1',
  words: [1, 2, 3, 4, 5].map((n) => ({ position: n, charType: n === 5 ? 'end' : 'word', textUthmani: n === 5 ? 'end' : `b${n}`, textIndopak: `p${n}`, textImlaei: `i${n}` })),
};
const mockAsked: number[][] = [];
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useVerseRange: (chapter: number, from: number, to: number) => {
    mockAsked.push([chapter, from, to]);
    return { data: mockArrived && to ? [mockBasmala] : undefined };
  },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const style = getMushafStyle('green');
const panel = (script: 'uthmani' | 'indopak' = 'uthmani') => (
  <MushafSurahPanel chapter={undefined} chapterId={2} showBismillah fit={null} family="UthmanicHafs" script={script} style={style} />
);
const basmala = () => screen.getByTestId('mushaf-basmala');

describe('Mushaf basmala', () => {
  beforeEach(() => {
    mockLoaded = false;
    mockArrived = true;
    mockAsked.length = 0;
  });

  it('is the fetched words of 1:1, without the end marker, while the page 1 font is not on the phone', async () => {
    await render(panel());
    expect(mockAsked).toContainEqual([1, 1, 1]);
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('UthmanicHafs');
    expect(basmala().props.children).toBe('b1 b2 b3 b4');
    expect(basmala().props.accessibilityLabel).toBe('spoken-1:1');
  });

  it('is drawn with the four 1:1 glyphs of the page 1 font once it is loaded, and still reads as text', async () => {
    mockLoaded = true;
    await render(panel());
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('QCF2P001');
    expect(basmala().props.children).toBe(BASMALA_QCF_GLYPHS);
    expect(basmala().props.accessibilityLabel).toBe('spoken-1:1');
  });

  it('keeps the fetched words of the chosen script for other scripts', async () => {
    mockLoaded = true;
    await render(panel('indopak'));
    expect(basmala().props.children).toBe('p1 p2 p3 p4');
  });

  it('shows no Arabic of its own until the ayah arrives, and is silent rather than reading glyph codes', async () => {
    mockArrived = false;
    await render(panel());
    expect(basmala().props.children).toBe('');
    mockLoaded = true;
    await render(panel());
    expect(basmala().props.children).toBe(BASMALA_QCF_GLYPHS);
    expect(basmala().props.accessible).toBe(false);
  });

  it('asks for nothing when the surah has no basmala above it', async () => {
    await render(<MushafSurahPanel chapter={undefined} chapterId={9} showBismillah={false} fit={null} family="UthmanicHafs" script="uthmani" style={style} />);
    expect(mockAsked.every(([, , to]) => to === 0)).toBe(true);
  });
});
