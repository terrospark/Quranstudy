import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { HEADER_HEIGHT, ReaderHeader } from '../ReaderHeader';
import { MODE_SWITCH_HEIGHT, useModeSwitchHeight, useReadingMode } from '../ReadingModeSwitch';
import * as menu from '../readerMenu';
import { useReaderSettings } from '../readerSettings';
import { StudyStrip } from '../StudyStrip';
import { surahChooserText } from '../surahChooserText';
import { SURAH_NAME_FONT, surahNameGlyph } from '../surahNameGlyph';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../river/useStartPortionHere', () => ({ useStartPortionHere: () => null }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
// Placeholder words standing for what Quran Foundation returns for 1:1, never typed Quran.
const mockBasmala = {
  verseKey: '1:1',
  textUthmani: 'spoken-1:1',
  words: [1, 2, 3, 4, 5].map((n) => ({ position: n, charType: n === 5 ? 'end' : 'word', textUthmani: n === 5 ? 'end' : `b${n}`, textIndopak: `p${n}`, textImlaei: `i${n}` })),
};
jest.mock('../../../api/queries', () => ({
  useChapters: jest.fn(() => ({ data: undefined })),
  useVerseRange: (_c: number, _from: number, to: number) => ({ data: to ? [mockBasmala] : undefined }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const yasin: Chapter = {
  id: 36,
  nameSimple: 'Ya-Sin',
  nameArabic: 'س',
  translatedName: 'Ya Sin',
  versesCount: 83,
  revelationPlace: 'makkah',
  firstPage: 440,
  bismillahPre: true,
};

const window = (width: number, height: number, fontScale = 1) =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width, height, scale: 2, fontScale });
const wrap = (el: ReactElement, side = 0) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 852, height: 393 }, insets: { top: 0, bottom: 0, left: side, right: side } }}>{el}</SafeAreaProvider>
);
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, number>;

beforeEach(() => {
  (router.push as jest.Mock).mockClear();
  useReadingMode.setState({ height: MODE_SWITCH_HEIGHT });
  useReaderSettings.setState({
    layout: 'wordByWord',
    mushafMotion: 'pages',
    script: 'uthmani',
    tajweed: false,
    showTranslation: true,
    showTransliteration: false,
    showWordMeanings: true,
  });
});
afterEach(() => jest.restoreAllMocks());

describe('the surah strip in Study', () => {
  const strip = (props = {}) => render(<StudyStrip chapter={yasin} chapterId={36} showBismillah fontScale={1} {...props} />);

  it('keeps the calligraphy, says the facts once, and opens the surah information', async () => {
    window(393, 852);
    await strip();
    const name = screen.getByRole('header', { name: yasin.nameArabic });
    expect(name.props.children).toBe(surahNameGlyph(36));
    expect(flat(name).fontFamily).toBe(SURAH_NAME_FONT);
    expect(screen.getByText('Surah 36 of 114 · 83 ayat · Makkah')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: surahChooserText.about }));
    expect(router.push).toHaveBeenCalledWith('/reader/info?chapter=36');
  });

  it('draws the basmala from the fetched ayah, in the bundled Mushaf face until the page font is here', async () => {
    window(393, 852);
    await strip();
    const basmala = screen.getByTestId('study-strip-basmala');
    expect(basmala.props.children).toBe('b1 b2 b3 b4');
    expect(basmala.props.accessibilityLabel).toBe('spoken-1:1');
    expect(StyleSheet.flatten(basmala.props.style).fontFamily).toBe('UthmanicHafs');
  });

  it('gives every button 44 pt and no text under 12 pt', async () => {
    window(320, 568);
    useReaderSettings.setState({ tajweed: true });
    await strip();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(3);
    buttons.forEach((b) => expect(flat(b).minHeight).toBeGreaterThanOrEqual(44));
    expect(flat(screen.getByTestId('study-strip-facts')).fontSize).toBeGreaterThanOrEqual(12);
  });

  it('offers the tajweed key only while tajweed colours the words', async () => {
    window(393, 852);
    await strip();
    expect(screen.queryByTestId('study-tajweed-key')).toBeNull();
    await screen.unmount();
    useReaderSettings.setState({ tajweed: true });
    await strip();
    await fireEvent.press(screen.getByTestId('study-tajweed-key'));
    expect(router.push).toHaveBeenCalledWith('/reader/tajweed?chapter=36');
  });

  it('is put away in a low window, where only the basmala is left', async () => {
    window(852, 393);
    await strip({ stowed: true });
    expect(screen.queryByTestId('study-strip')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.toJSON()).toBeTruthy();
    await screen.unmount();
    await strip({ stowed: true, showBismillah: false });
    expect(screen.queryAllByText(/./)).toHaveLength(0);
  });

  it('without chapter data it names the surah by number and has nothing to open', async () => {
    window(393, 852);
    await strip({ chapter: undefined });
    expect(screen.getByText(copy.surahNumber(36))).toBeTruthy();
    expect(screen.queryByTestId('study-strip-facts')).toBeNull();
    expect(screen.getByRole('button', { name: surahChooserText.about }).props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('the reader bar on a phone on its side', () => {
  const Room = () => <View testID="room" style={{ height: useModeSwitchHeight() }} />;
  const room = () => flat(screen.getByTestId('room')).height;
  const head = (side = 0) =>
    render(wrap(<><ReaderHeader chapter={36} meta={yasin} onClose={jest.fn()} onTafsir={jest.fn()} /><Room /></>, side));

  it.each(['wordByWord', 'mushaf'] as const)('is one row, with the switch in it (%s)', async (layout) => {
    window(852, 393);
    useReaderSettings.setState({ layout });
    await head();
    expect(screen.getAllByTestId('reading-mode-switch')).toHaveLength(1);
    screen.getAllByRole('radio').forEach((r) => expect(flat(r).minHeight).toBeGreaterThanOrEqual(44));
    expect(room()).toBe(0);
    // Laying the switch out in the row must not claim room under the header again.
    expect(screen.getByTestId('reading-mode-switch').props.onLayout).toBeUndefined();
    await fireEvent.press(screen.getByRole('radio', { name: layout === 'mushaf' ? copy.readerModeStudy : copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe(layout === 'mushaf' ? 'wordByWord' : 'mushaf');
  });

  it('keeps its two rows upright, on a small phone and on an iPad on its side', async () => {
    for (const [w, h] of [[393, 852], [320, 568], [1180, 820]]) {
      window(w, h);
      await head();
      expect(room()).toBe(MODE_SWITCH_HEIGHT);
      await screen.unmount();
    }
  });

  it('leaves the scrolling Mushaf its own room: that view has another header', async () => {
    window(852, 393);
    useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' });
    await render(<Room />);
    expect(room()).toBe(MODE_SWITCH_HEIGHT);
  });

  it('keeps Back and More out from under the notch', async () => {
    window(852, 393);
    await head(59);
    const row = screen.getByTestId('reader-header-row');
    expect(flat(row)).toMatchObject({ paddingLeft: 59, paddingRight: 59, minHeight: HEADER_HEIGHT });
  });

  it("puts the strip's actions in More, and only there", async () => {
    const shown = jest.spyOn(menu, 'showReaderMenu').mockImplementation(() => undefined);
    const titles = async () => {
      await fireEvent.press(screen.getByRole('button', { name: copy.readerMore }));
      return (shown.mock.calls.at(-1)![0] as { title: string; run: () => void }[]);
    };
    useReaderSettings.setState({ tajweed: true });
    window(852, 393);
    await head();
    const low = await titles();
    expect(low.map((i) => i.title)).toEqual(
      expect.arrayContaining([surahChooserText.about, copy.studyShowHintTranslit, copy.studyShowHintArabic, copy.tajweedLegendTitle]),
    );
    low.find((i) => i.title === copy.studyShowHintArabic)!.run();
    expect(useReaderSettings.getState()).toMatchObject({ showTranslation: false, showTransliteration: false, showWordMeanings: false });
    await screen.unmount();
    window(393, 852);
    await head();
    const upright = (await titles()).map((i) => i.title);
    expect(upright).toContain(surahChooserText.about);
    expect(upright).not.toContain(copy.tajweedLegendTitle);
    expect(upright).not.toContain(copy.studyShowHintMeaning);
  });
});
