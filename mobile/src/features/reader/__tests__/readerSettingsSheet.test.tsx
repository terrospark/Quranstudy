import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { columnWidth } from '../settings/tiles';
import { router } from 'expo-router';
import { useActiveLearnerId, useReciters, useVerseByKey, useVerses } from '../../../api/queries';
import { copy } from '../../../copy';
import { usePlayback } from '../../../state/playback';
import { MUSHAF_PAPER_IDS, MUSHAF_STYLE_IDS, getMushafStyle } from '../mushafStyles';
import { ReaderSettingsSheet } from '../ReaderSettingsSheet';
import { setReadingPlaceSource, useReadingMode } from '../ReadingModeSwitch';
import { READER_VISUAL_DEFAULTS, useReaderSettings } from '../readerSettings';
import { settingsText } from '../text/settings';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  useVerseRange: () => ({ data: undefined }),
  useActiveLearnerId: jest.fn(),
  useReciters: jest.fn(),
  useVerses: jest.fn(() => ({ data: undefined })),
  useVerseByKey: jest.fn(() => ({ data: undefined })),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const openTab = async (id: 'page' | 'meaning' | 'sound' | 'aids') => {
  await fireEvent.press(screen.getByTestId(`settings-tab-${id}`));
};

beforeEach(() => {
  useReaderSettings.setState({
    ...READER_VISUAL_DEFAULTS,
    layout: 'wordByWord',
    mushafMotion: 'pages',
    followRecitation: true,
    reciterId: 7,
    reciterKind: 'ayah',
    reciterSource: 'qf',
  });
  useReadingMode.setState({ carried: null });
  usePlayback.setState({ prefs: {} });
  setReadingPlaceSource(null);
  (router.push as jest.Mock).mockClear();
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useReciters as jest.Mock).mockReturnValue({
    data: [{ id: 7, kind: 'ayah', source: 'qf', name: 'Mishari Rashid al-Afasy' }],
  });
});

describe('reader settings sheet: four tabs', () => {
  it('opens on Page and shows one group at a time under the live preview', async () => {
    await render(<ReaderSettingsSheet />);
    expect(screen.getByTestId('reader-settings-preview')).toBeTruthy();
    for (const name of ['Page', 'Meaning', 'Sound', 'Reading aids']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: 'Page' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('settings-panel-page')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: copy.showTranslation })).toBeNull();

    await openTab('meaning');
    expect(screen.getByRole('switch', { name: copy.showTranslation })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerLargerTranslation })).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.readerLargerText })).toBeNull();
    // The preview stays while the group changes.
    expect(screen.getByTestId('reader-settings-preview')).toBeTruthy();

    await openTab('sound');
    expect(screen.getByRole('button', { name: copy.reciter }).props.accessibilityValue).toEqual({
      text: 'Mishari Rashid al-Afasy',
    });
    expect(screen.getByRole('switch', { name: copy.dimWhilePlaying })).toBeTruthy();
    expect(screen.getByTestId('glow-colour-gold')).toBeTruthy();

    await openTab('aids');
    expect(screen.getByTestId('tajweed-switch')).toBeTruthy();
    expect(screen.getByRole('switch', { name: copy.readerKeepScreenOn })).toBeTruthy();
    expect(screen.getByRole('button', { name: settingsText.offlineMushaf }).props.accessibilityValue).toEqual({
      text: '0 of 604 pages',
    });
  });

  it('leaves out what the app cannot do yet', async () => {
    await render(<ReaderSettingsSheet />);
    for (const id of ['page', 'meaning', 'sound', 'aids'] as const) {
      await openTab(id);
      expect(screen.queryByText(/Offline recitation/i)).toBeNull();
      expect(screen.queryByText(/Instant start/i)).toBeNull();
      expect(screen.queryByText(/Meaning ribbon/i)).toBeNull();
      expect(screen.queryByText(/today's portion/i)).toBeNull();
    }
  });
});

describe('reader settings sheet: Page', () => {
  it('"Mushaf moves by" carries the reading place when the motion changes', async () => {
    const place = { chapter: 2, verseKey: '2:6', page: 3 } as never;
    setReadingPlaceSource(() => place);
    await act(async () => useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'pages' }));
    await render(<ReaderSettingsSheet />);
    expect(screen.getByRole('radio', { name: 'Turn pages' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Scroll freely' }));
    expect(useReaderSettings.getState()).toMatchObject({ mushafMotion: 'scroll', motionChosen: true, layout: 'mushaf' });
    expect(useReadingMode.getState().carried).toBe(place);
  });

  it('offers Study and Mushaf only, and keeps the place across that change too', async () => {
    const place = { chapter: 1, verseKey: '1:2', page: 1 } as never;
    setReadingPlaceSource(() => place);
    await render(<ReaderSettingsSheet />);
    expect(screen.getByRole('radio', { name: copy.readerModeStudy })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: copy.readerLayoutMushaf }));
    expect(useReaderSettings.getState().layout).toBe('mushaf');
    expect(useReadingMode.getState().carried).toBe(place);
  });

  it('lists every paper the app has, whatever their number, and picks one', async () => {
    await act(async () => useReaderSettings.setState({ layout: 'mushaf' }));
    await render(<ReaderSettingsSheet />);
    for (const id of MUSHAF_PAPER_IDS) expect(screen.getByTestId(`paper-${id}`)).toBeTruthy();
    const last = MUSHAF_STYLE_IDS.at(-1)!;
    await fireEvent.press(screen.getByRole('radio', { name: getMushafStyle(last).name }));
    expect(useReaderSettings.getState().mushafStyle).toBe(last);
    expect(screen.getByTestId(`paper-${last}`).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByRole('button', { name: copy.readerMushafStyle }));
    expect(router.push).toHaveBeenCalledWith('/mushaf-style');
  });

  it('shows the Study page style in Study and the paper in Mushaf', async () => {
    await render(<ReaderSettingsSheet />);
    expect(screen.getByLabelText(copy.readerPageStyle)).toBeTruthy();
    expect(screen.queryByTestId(`paper-${MUSHAF_STYLE_IDS[0]}`)).toBeNull();
    await act(async () => useReaderSettings.setState({ layout: 'mushaf' }));
    expect(screen.queryByLabelText(copy.readerPageStyle)).toBeNull();
    expect(screen.getByTestId(`paper-${MUSHAF_STYLE_IDS[0]}`)).toBeTruthy();
  });
});

describe('reader settings sheet: reset', () => {
  it('resets the look, stays on the open tab, and leaves layout and motion alone', async () => {
    await act(async () => useReaderSettings.setState({ layout: 'mushaf', mushafMotion: 'scroll' }));
    await render(<ReaderSettingsSheet />);
    const reset = () => screen.getByRole('button', { name: 'Reset to defaults' });
    expect(reset().props.accessibilityState).toMatchObject({ disabled: true });

    await openTab('aids');
    await fireEvent(screen.getByRole('switch', { name: copy.readerKeepScreenOn }), 'valueChange', true);
    expect(useReaderSettings.getState().keepScreenOn).toBe(true);
    expect(reset().props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(reset());
    expect(useReaderSettings.getState()).toMatchObject({
      keepScreenOn: false,
      fontScale: 1,
      layout: 'mushaf',
      mushafMotion: 'scroll',
    });
    expect(screen.getByTestId('settings-panel-aids')).toBeTruthy();
    expect(reset().props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe('reader settings sheet: Sound and Reading aids', () => {
  it('shows the choices as tiles: page colour, script, and Box or Glow drawn on a word', async () => {
    await render(<ReaderSettingsSheet />);
    expect(screen.getByTestId('reader-settings-scroll').props.stickyHeaderIndices).toEqual([1]);
    await fireEvent.press(screen.getByTestId('page-style-night'));
    expect(useReaderSettings.getState().readerStyle).toBe('night');
    await fireEvent.press(screen.getByTestId('script-option-naskh'));
    expect(useReaderSettings.getState().script).toBe('naskh');
    expect(screen.getByTestId('script-option-naskh').props.accessibilityState).toMatchObject({ selected: true });
    await openTab('sound');
    expect(screen.getByTestId('highlight-glow').props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByTestId('highlight-box'));
    expect(useReaderSettings.getState().highlightStyle).toBe('box');
  });

  it('opens the reciter list and saves "carry on to the next surah" for the learner', async () => {
    await render(<ReaderSettingsSheet />);
    await openTab('sound');
    await fireEvent.press(screen.getByRole('button', { name: copy.reciter }));
    expect(router.push).toHaveBeenCalledWith('/reader/reciter');
    const carryOn = () => screen.getByRole('switch', { name: 'Carry on to the next surah' });
    expect(carryOn().props.value).toBe(false);
    await fireEvent(carryOn(), 'valueChange', true);
    expect(usePlayback.getState().prefsFor('L1').autoAdvance).toBe(true);
    expect(carryOn().props.value).toBe(true);
  });

  it('hides the per-learner switch when nobody is signed in, and the ayah highlight switch outside the Mushaf', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(<ReaderSettingsSheet />);
    await openTab('sound');
    expect(screen.queryByRole('switch', { name: 'Carry on to the next surah' })).toBeNull();
    expect(screen.queryByRole('switch', { name: copy.followRecitation })).toBeNull();
    await act(async () => useReaderSettings.setState({ layout: 'mushaf' }));
    await fireEvent(screen.getByRole('switch', { name: copy.followRecitation }), 'valueChange', false);
    expect(useReaderSettings.getState().followRecitation).toBe(false);
  });

  it('opens the tajweed guide and the offline Mushaf', async () => {
    await render(<ReaderSettingsSheet />);
    await openTab('aids');
    await fireEvent.press(screen.getByRole('link', { name: 'Tajweed colour guide' }));
    expect(router.push).toHaveBeenCalledWith('/reader/tajweed');
    await fireEvent.press(screen.getByRole('button', { name: 'Offline Mushaf' }));
    expect(router.push).toHaveBeenCalledWith('/offline-mushaf');
    await fireEvent.press(screen.getByRole('radio', { name: copy.recallHideArabic }));
    expect(useReaderSettings.getState().recallHide).toBe('arabic');
  });
});

describe('a grid of tiles', () => {
  it('gives each tile its share of the row, over the equal split a single row uses', () => {
    expect(columnWidth(2)).toEqual({ flexGrow: 0, flexShrink: 0, flexBasis: '48.5%' });
  });
});

describe('the Quran words in the samples', () => {
  // Stand-in strings, not Quran: the sheet must draw whatever was fetched.
  const word = (position: number) => ({
    position,
    charType: 'word',
    textUthmani: `u${position}`,
    textImlaei: `i${position}`,
    textIndopak: `p${position}`,
    textTajweed: `<rule class=ghunnah>t${position}</rule>`,
    translation: { text: `gloss-${position}` },
  });
  const hidden = { includeHiddenElements: true };

  afterEach(() => {
    (useVerses as jest.Mock).mockReturnValue({ data: undefined });
    (useVerseByKey as jest.Mock).mockReturnValue({ data: undefined });
  });

  it('draws the fetched words of the ayah the preview names, in the chosen script', async () => {
    (useVerseByKey as jest.Mock).mockReturnValue({ data: { words: [32, 33, 34, 35, 36].map(word) } });
    await render(<ReaderSettingsSheet />);
    expect(useVerseByKey).toHaveBeenCalledWith('24:35', 20);
    for (const text of ['u33', 'u34', 'u35']) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('u32')).toBeNull();
    expect(screen.queryByText('u36')).toBeNull();

    await act(async () => useReaderSettings.setState({ script: 'indopak' }));
    expect(screen.getByText('p33')).toBeTruthy();
    expect(screen.queryByText('u33')).toBeNull();

    // Tajweed colours come from Quran Foundation's own markup for these words.
    await act(async () => useReaderSettings.setState({ script: 'uthmani', tajweed: true }));
    expect(screen.getByText('t34')).toBeTruthy();
  });

  it('shows the meanings and the chosen translation as fetched, without footnote marks', async () => {
    (useVerseByKey as jest.Mock).mockReturnValue({
      data: { words: [33, 34, 35].map(word), translations: [{ resourceId: 85, text: 'Fetched meaning<sup foot_note=1>1</sup>.' }] },
    });
    useReaderSettings.setState({ translationId: 85, layout: 'wordByWord', showWordMeanings: true, showTranslation: true });
    await render(<ReaderSettingsSheet />);
    expect(useVerseByKey).toHaveBeenCalledWith('24:35', 85);
    expect(screen.getByText('gloss-34')).toBeTruthy();
    const translation = screen.getByTestId('reader-settings-preview-translation');
    expect(translation.props.children).toBe('Fetched meaning.');
    expect(translation.props.numberOfLines).toBe(2);
    await act(async () => useReaderSettings.setState({ translationId: 20 }));
  });

  it('spells each script choice as fetched', async () => {
    (useVerses as jest.Mock).mockReturnValue({ data: [{ verseKey: '1:1', words: [word(1), word(2), word(3)] }] });
    await render(<ReaderSettingsSheet />);
    expect(screen.getAllByText('i2', hidden)).toHaveLength(1);
    expect(screen.getAllByText('p2', hidden)).toHaveLength(1);
    expect(screen.queryByText('i3', hidden)).toBeNull();
  });

  it('shows no Quran words at all until they arrive', async () => {
    await render(<ReaderSettingsSheet />);
    await openTab('sound');
    expect(screen.getByTestId('highlight-glow')).toBeTruthy();
    const arabic = screen.queryAllByText(/[\u0621-\u064A]/, hidden).map((n) => String(n.props.children));
    // Single letters are signs on buttons; anything longer would be a word.
    expect(arabic.filter((text) => text.replace(/[^\u0621-\u064A]/g, '').length > 1)).toEqual([]);
  });
});
