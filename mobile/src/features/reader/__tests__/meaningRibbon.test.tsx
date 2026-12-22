import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useChapters, useVerses } from '../../../api/queries';
import { resetAllHints, useHints } from '../../hints';
import { useAyahSelection } from '../ayahSelection';
import { MeaningRibbon } from '../MeaningRibbon';
import { MushafPageError } from '../MushafPager';
import { groupMushafLines, MushafLine, MushafPageFooter } from '../MushafLines';
import { getMushafStyle } from '../mushafStyles';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useVerseRange: () => ({ data: undefined }), useChapters: jest.fn(), useVerses: jest.fn(), useVersesByPage: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (position: number, charType = 'word') => ({
  position,
  charType,
  textUthmani: charType === 'word' ? `كلمة${position}` : '',
  textImlaei: '',
  textIndopak: '',
  translation: { text: `gloss ${position}`, languageName: 'english' },
  transliteration: { text: `tr ${position}`, languageName: 'english' },
  audioUrl: null,
  pageNumber: 3,
  lineNumber: 1,
  location: `2:6:${position}`,
});
const verses = [5, 6, 7].map((n) => ({
  id: n,
  verseKey: `2:${n}`,
  verseNumber: n,
  textUthmani: '',
  pageNumber: 3,
  juzNumber: 1,
  words: [word(1), word(2), word(3, 'end')],
  translations: [{ resourceId: 20, resourceName: 'Saheeh International', text: `Meaning of ayah ${n}<sup>1</sup>` }],
}));

beforeEach(() => {
  jest.clearAllMocks();
  (useChapters as jest.Mock).mockReturnValue({ data: [{ id: 2, nameSimple: 'Al-Baqarah', nameArabic: 'البقرة', versesCount: 286 }] });
  (useVerses as jest.Mock).mockReturnValue({ data: verses, isLoading: false });
  useAyahSelection.setState({ verseKey: null, tapSelects: false, show: 'meaning', words: false });
  resetAllHints();
});

describe('MeaningRibbon', () => {
  it('draws nothing until an ayah is selected, and turns tap-to-select on while mounted', async () => {
    const view = await render(<MeaningRibbon />);
    expect(screen.queryByTestId('meaning-ribbon')).toBeNull();
    expect(useAyahSelection.getState().tapSelects).toBe(true);
    await view.unmount();
    expect(useAyahSelection.getState().tapSelects).toBe(false);
  });

  it('shows the ayah, its meaning, and cycles to transliteration and Arabic', async () => {
    useAyahSelection.setState({ verseKey: '2:6' });
    await render(<MeaningRibbon />);
    expect(screen.getByText('Al-Baqarah 2:6')).toBeTruthy();
    expect(screen.getByTestId('meaning-ribbon-text').props.children).toBe('Meaning of ayah 6');
    await fireEvent.press(screen.getByLabelText('Showing the meaning. Change what is shown'));
    expect(screen.getByText('tr 1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('meaning-ribbon-show'));
    expect(screen.getByTestId('meaning-ribbon-arabic').props.children).toBe('كلمة1 كلمة2');
  });

  it('steps between ayahs, opens word by word, and closes', async () => {
    useAyahSelection.setState({ verseKey: '2:6' });
    await render(<MeaningRibbon />);
    await fireEvent.press(screen.getByLabelText('Next ayah'));
    expect(useAyahSelection.getState().verseKey).toBe('2:7');
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(useAyahSelection.getState().verseKey).toBe('2:5');
    expect(screen.queryByTestId('meaning-ribbon-words')).toBeNull();
    await fireEvent.press(screen.getByText('Word by word'));
    expect(screen.getByLabelText('gloss 1, tr 1')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close meaning'));
    expect(screen.queryByTestId('meaning-ribbon')).toBeNull();
  });

  it('hands Tafsir, From here and More to the screen, with defaults for Tafsir and More', async () => {
    useAyahSelection.setState({ verseKey: '2:6' });
    const onFromHere = jest.fn();
    const view = await render(<MeaningRibbon onFromHere={onFromHere} />);
    await fireEvent.press(screen.getByLabelText('Play from this ayah'));
    expect(onFromHere).toHaveBeenCalledWith('2:6');
    await fireEvent.press(screen.getByText('Tafsir'));
    expect(router.push).toHaveBeenCalledWith('/reader/tafsir?key=2:6');
    await fireEvent.press(screen.getByLabelText('More for this ayah'));
    expect(router.push).toHaveBeenCalledWith('/reader/ayah?key=2:6');
    await view.unmount();
    useAyahSelection.setState({ verseKey: '2:6' });
    await render(<MeaningRibbon />);
    expect(screen.queryByText('From here')).toBeNull();
    expect(screen.queryByLabelText('Change translation')).toBeNull();
  });
});

describe('tap an ayah on the page', () => {
  const line = () => groupMushafLines(verses.slice(1, 2) as never).find((item) => item.type === 'line')!;
  const drawLine = () => (
    <MushafLine item={line()} fontScale={1} script="uthmani" tajweed={false} readerStyle="classic" highlightStyle="glow" fadeMs={120} startingVerseKey={null} />
  );

  it('selects the ayah while a ribbon is up, and a second tap clears it', async () => {
    useAyahSelection.setState({ tapSelects: true });
    await render(drawLine());
    await fireEvent.press(screen.getByText('كلمة1'));
    expect(useAyahSelection.getState().verseKey).toBe('2:6');
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('كلمة2'));
    expect(useAyahSelection.getState().verseKey).toBeNull();
  });

  it('opens the word as before when no ribbon is up', async () => {
    await render(drawLine());
    await fireEvent.press(screen.getByText('كلمة1'));
    expect(useAyahSelection.getState().verseKey).toBeNull();
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=2:6:1');
  });

  describe('the first Reader hint is done by any tap on an ayah', () => {
    const done = () => useHints.getState().done.includes('reader.ayah');

    it('a tap that selects the ayah (ribbon up) records it', async () => {
      useAyahSelection.setState({ tapSelects: true });
      await render(drawLine());
      expect(done()).toBe(false);
      await fireEvent.press(screen.getByText('كلمة1'));
      expect(useAyahSelection.getState().verseKey).toBe('2:6');
      expect(done()).toBe(true);
    });

    it('a tap handed to onAyahPress (the Scroll surface) records it', async () => {
      const onAyahPress = jest.fn();
      await render(
        <MushafLine item={line()} fontScale={1} script="uthmani" tajweed={false} readerStyle="classic" highlightStyle="glow" fadeMs={120} startingVerseKey={null} onAyahPress={onAyahPress} />,
      );
      await fireEvent.press(screen.getByText('كلمة1'));
      expect(onAyahPress).toHaveBeenCalledWith('2:6', expect.anything());
      expect(done()).toBe(true);
    });

    it('a long press that opens the ayah actions records it', async () => {
      await render(drawLine());
      await fireEvent(screen.getByText('كلمة1'), 'longPress', { stopPropagation: jest.fn() });
      expect(router.push).toHaveBeenCalledWith('/reader/ayah?key=2:6');
      expect(done()).toBe(true);
    });
  });
});

describe('Mushaf page footer and error state', () => {
  it('reads Juz and Hizb, the page number, then the hint', async () => {
    await render(<MushafPageFooter pageNumber={106} juz={6} hizb={11} />);
    expect(screen.getByText('Juz 6 · Hizb 11')).toBeTruthy();
    expect(screen.getByText('106')).toBeTruthy();
    expect(screen.getByText('Swipe to turn')).toBeTruthy();
  });

  it('names the surah instead of the hint when two pages show', async () => {
    await render(<MushafPageFooter pageNumber={4} juz={1} hizb={1} trailing="Al-Baqarah" />);
    expect(screen.getByText('Al-Baqarah')).toBeTruthy();
    expect(screen.queryByText('Swipe to turn')).toBeNull();
  });

  it('says the page is missing and offers both ways out', async () => {
    const onRetry = jest.fn();
    await render(<MushafPageError pageNumber={12} style={getMushafStyle('green')} compact={false} onRetry={onRetry} />);
    expect(screen.getByText('Page 12 is not on your phone yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('Download the Mushaf'));
    expect(router.push).toHaveBeenCalledWith('/offline-mushaf');
  });
});
