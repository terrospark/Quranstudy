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
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const style = getMushafStyle('green');
const panel = (script: 'uthmani' | 'indopak' = 'uthmani') => (
  <MushafSurahPanel chapter={undefined} chapterId={2} showBismillah fit={null} family="UthmanicHafs" script={script} style={style} />
);
const basmala = () => screen.getByTestId('mushaf-basmala');

describe('Mushaf basmala', () => {
  it('is typed text while the page 1 font is not on the phone', async () => {
    mockLoaded = false;
    await render(panel());
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('UthmanicHafs');
    expect(basmala().props.children).not.toBe(BASMALA_QCF_GLYPHS);
  });

  it('is drawn with the four 1:1 glyphs of the page 1 font once it is loaded, and still reads as text', async () => {
    mockLoaded = true;
    await render(panel());
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('QCF2P001');
    expect(basmala().props.children).toBe(BASMALA_QCF_GLYPHS);
    expect(basmala().props.accessibilityLabel).toContain('بِسْمِ');
  });

  it('keeps the typed basmala for other scripts', async () => {
    mockLoaded = true;
    await render(panel('indopak'));
    expect(basmala().props.children).not.toBe(BASMALA_QCF_GLYPHS);
  });
});
