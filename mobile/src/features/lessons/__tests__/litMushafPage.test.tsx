import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { QuranLessonCurriculum } from '../../../api/quranLessons';
import { page1Verses } from '../../../test-utils/page1';
import { learnPath } from '../learnPath';
import { litText } from '../learnText';
import { FALLBACK_SCALE, LitMushafPage } from '../LitMushafPage';

const mockFont = { verses: { data: page1Verses as unknown, isError: false }, family: 'QCF2P001' as string | null, holding: false };
jest.mock('../../../api/queries', () => ({ useVersesByPage: () => mockFont.verses }));
jest.mock('../../reader/qcfFont', () => ({ useQcfPageFont: () => mockFont.family, useHoldForQcfFont: () => mockFont.holding }));

const IDS = ['stage1-lesson-1', 'stage1-lesson-2', 'stage1-lesson-3', 'stage1-lesson-4'];
const curriculum: QuranLessonCurriculum = {
  version: 1,
  stages: [{ stage: 1, title: 'Foundations' }] as never,
  lessons: IDS.map(
    (id, i) =>
      ({
        id,
        stage: 1,
        order: i + 1,
        title: `Lesson ${i + 1}`,
        arabicTitle: '',
        subtitle: '',
        estimatedMinutes: 4,
        coveragePercent: [12, 22, 32, 41][i],
        teach: [],
        practice: [],
        apply: {} as never,
      }) as never,
  ),
};
const path = learnPath(curriculum, new Set(['stage1-lesson-1']));

beforeEach(() => {
  mockFont.family = 'QCF2P001';
  mockFont.holding = false;
  mockFont.verses.data = page1Verses;
  mockFont.verses.isError = false;
});

const ink = (location: string, index = 0) => screen.getAllByTestId(`lit-ink-${location}`)[index]!;
const textStyle = (location: string, index = 0) => StyleSheet.flatten(ink(location, index).props.style);

describe('LitMushafPage', () => {
  it('draws page 1 in its own QCF glyphs, line by line, right to left', async () => {
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    for (const n of [2, 3, 4, 5, 6, 7, 8]) expect(screen.getByTestId(`lit-line-${n}`)).toBeTruthy();
    const line = StyleSheet.flatten(screen.getByTestId('lit-line-3').props.style);
    expect(line).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse', flexWrap: 'nowrap', justifyContent: 'center' });
    const word = textStyle('1:2:3');
    expect(word.fontFamily).toBe('QCF2P001');
    expect(ink('1:2:3').props.children).toBe('ﱈ');
  });

  it('tells a tapped word’s meaning and where it is taught', async () => {
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    expect(screen.getByText(litText.hintKnown)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lit-word-1:5:1'));
    expect(screen.getByText(litText.wordLater(4, 'Lesson 4'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lit-word-1:4:1'));
    expect(screen.getByText(litText.wordUnplanned)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lit-word-1:2:3'));
    expect(screen.getByText('the Lord')).toBeTruthy();
    expect(screen.getByText(litText.wordKnown)).toBeTruthy();
    expect(screen.getByText(litText.wordsKnown(5, 29))).toBeTruthy();
  });

  it('gives each word a spoken label and keeps ayah markers out of the way', async () => {
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    expect(screen.getByTestId('lit-word-1:2:3').props.accessibilityLabel).toBe(`${page1Verses[1]!.words[2]!.textUthmani}. the Lord. ${litText.wordKnown}`);
    expect(screen.queryByTestId('lit-word-1:2:5')).toBeNull();
  });

  it('falls back to UthmanicHafs, smaller, when the page font cannot load', async () => {
    const view = await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    const qcfSize = textStyle('1:2:3').fontSize as number;
    await view.unmount();
    mockFont.family = null;
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    const word = textStyle('1:2:3');
    expect(word.fontFamily).toBe('UthmanicHafs');
    expect(ink('1:2:3').props.children).toBe(page1Verses[1]!.words[2]!.textUthmani);
    expect(word.fontSize).toBeCloseTo(qcfSize * FALLBACK_SCALE, 5);
  });

  it('holds a same-height skeleton while the page font is still coming', async () => {
    mockFont.family = null;
    mockFont.holding = true;
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    expect(screen.getByTestId('lit-skeleton', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('lit-line-2')).toBeNull();
  });

  it('says so when page 1 cannot be fetched', async () => {
    mockFont.verses.data = undefined as never;
    mockFont.verses.isError = true;
    await render(<LitMushafPage path={path} progressKnown initialWidth={358} />);
    expect(screen.getByText(litText.pageUnavailable)).toBeTruthy();
  });

  it('makes no claim about the learner when progress is unknown', async () => {
    await render(<LitMushafPage path={path} progressKnown={false} initialWidth={358} />);
    expect(screen.getByText(litText.hintNeutral)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lit-word-1:2:3'));
    expect(screen.getByText('the Lord')).toBeTruthy();
    for (const claim of [litText.wordKnown, litText.wordNext, litText.wordUnplanned]) expect(screen.queryByText(claim)).toBeNull();
    expect(screen.getByTestId('lesson-bar').props.accessibilityLabel).toBeUndefined();
    expect(screen.queryByText(litText.wordsKnown(5, 29))).toBeNull();
  });

  it('caps the page font on a wide screen', async () => {
    await render(<LitMushafPage path={path} progressKnown initialWidth={980} />);
    expect(textStyle('1:2:3').fontSize).toBeLessThanOrEqual(30);
  });
});
