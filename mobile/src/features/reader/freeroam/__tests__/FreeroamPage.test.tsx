import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement } from 'react';
import { useChapters, useVersesByPage } from '../../../../api/queries';
import type { Chapter, Verse, Word } from '../../../../api/types';
import { FreeroamPage } from '../FreeroamPage';
import { usePlayer } from '../../../../audio/player';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) },
}));
jest.mock('../../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../../api/queries', () => ({
  useChapters: jest.fn(),
  useVersesByPage: jest.fn(),
  useVerseRange: () => ({ data: undefined }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const PAGE = 3;
const WORDS_PER_LINE = 4;

function word(key: string, position: number, line: number, charType = 'word'): Word {
  const text = charType === 'word' ? `كلمةطويلة${line}${position}` : '';
  return {
    position,
    charType,
    textUthmani: text,
    textImlaei: text,
    textIndopak: text,
    translation: { text: 'gloss', languageName: 'english' },
    transliteration: { text: 'tr', languageName: 'english' },
    audioUrl: null,
    pageNumber: PAGE,
    lineNumber: line,
    location: `${key}:${position}`,
  };
}

/** One verse per printed line: surah 2 verses 1-7 on lines 1-7, surah 3 verses 1-8 on lines 8-15. */
const verses: Verse[] = Array.from({ length: 15 }, (_, i) => {
  const line = i + 1;
  const chapter = line <= 7 ? 2 : 3;
  const verseNumber = line <= 7 ? line : line - 7;
  const key = `${chapter}:${verseNumber}`;
  return {
    id: line,
    verseKey: key,
    verseNumber,
    textUthmani: '',
    pageNumber: PAGE,
    juzNumber: 1,
    words: [
      ...Array.from({ length: WORDS_PER_LINE }, (_, p) => word(key, p + 1, line)),
      word(key, WORDS_PER_LINE + 1, line, 'end'),
    ],
    translations: [],
  };
});

const chapters = [
  { id: 2, nameArabic: 'البقرة', nameSimple: 'Al-Baqarah', revelationPlace: 'madinah', versesCount: 286, bismillahPre: true },
  { id: 3, nameArabic: 'آل عمران', nameSimple: 'Ali Imran', revelationPlace: 'madinah', versesCount: 200, bismillahPre: true },
] as unknown as Chapter[];

const props = {
  pageNumber: PAGE,
  width: 390,
  script: 'uthmani' as const,
  tajweed: false,
  readerStyle: 'classic' as const,
  highlightStyle: 'glow' as const,
  playingVerseKey: null,
  startingVerseKey: null,
  onVersePress: jest.fn(),
};

const allWordText = verses.flatMap((v) => v.words.filter((w) => w.charType === 'word').map((w) => w.textUthmani));

beforeEach(() => {
  (useVersesByPage as jest.Mock).mockImplementation((page: number) => ({
    data: verses.filter((v) => v.pageNumber === page),
    isLoading: false,
  }));
  (useChapters as jest.Mock).mockReturnValue({ data: chapters });
});

describe('FreeroamPage', () => {
  it('at minimum zoom sets the fixed 15-line page', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={1} />));
    for (let line = 1; line <= 15; line += 1) {
      expect(screen.getByTestId(`line-${PAGE}:${line}`)).toBeTruthy();
    }
    expect(screen.queryByTestId(`freeroam-reflow-${PAGE}`)).toBeNull();
  });

  it('when zoomed in reflows into a different number of lines with the same words in the same order', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={1.6} />));
    const reflow = screen.getByTestId(`freeroam-reflow-${PAGE}`);
    const lines = screen.getAllByTestId(/^freeroam-line-/);
    expect(lines.length).not.toBe(15);
    expect(reflow).toBeTruthy();
    const drawn = screen
      .getAllByTestId(/^freeroam-word-/)
      .map((node) => node.props.testID as string)
      .filter((id) => !id.endsWith(':end'));
    expect(drawn).toEqual(verses.flatMap((v) => v.words.filter((w) => w.charType === 'word').map((w) => `freeroam-word-${w.location}`)));
    expect(allWordText.length).toBe(15 * WORDS_PER_LINE);
  });

  it('draws a page divider carrying the page number after the page', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={1} />));
    const divider = screen.getByTestId(`freeroam-divider-${PAGE}`);
    expect(divider).toHaveTextContent(String(PAGE));
  });

  it('draws one surah banner for each surah that starts on the page', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={1.6} />));
    expect(screen.getAllByTestId('mushaf-chapter-header')).toHaveLength(2);
  });

  describe('tapping an ayah', () => {
    const fill = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.backgroundColor;

    it('reports the ayah when a reflowed word is pressed', async () => {
      const onVersePress = jest.fn();
      await render(wrap(<FreeroamPage {...props} onVersePress={onVersePress} zoom={1.6} />));
      await fireEvent.press(screen.getByTestId('freeroam-word-2:3:2'));
      // With the band of the ayah's reflowed lines, so the card can clear all of them.
      expect(onVersePress).toHaveBeenCalledWith('2:3', expect.any(Number), { top: expect.any(Number), bottom: expect.any(Number) });
      const band = onVersePress.mock.calls[0][2];
      expect(band.bottom - band.top).toBeGreaterThan(0);
    });

    it('lights every word of the selected ayah and no other when reflowed', async () => {
      await render(wrap(<FreeroamPage {...props} selectedVerseKey="2:3" zoom={1.6} />));
      const ofAyah = screen.getAllByTestId(/^freeroam-word-2:3:/).map((node) => node.props.testID as string);
      expect(ofAyah.length).toBeGreaterThan(4);
      for (const id of ofAyah) expect(fill(id)).toBeTruthy();
      expect(fill('freeroam-word-2:4:1')).toBeUndefined();
    });

    it('reports the ayah, instead of opening the word sheet, when a fixed-page word is pressed', async () => {
      const onVersePress = jest.fn();
      await render(wrap(<FreeroamPage {...props} onVersePress={onVersePress} zoom={1} />));
      await fireEvent.press(screen.getByTestId('mushaf-word-2:3:2'));
      expect(onVersePress.mock.calls[0][0]).toBe('2:3');
      expect(jest.requireMock('expo-router').router.push).not.toHaveBeenCalled();
    });

    it('lights the selected ayah on the fixed page too', async () => {
      await render(wrap(<FreeroamPage {...props} selectedVerseKey="2:3" zoom={1} />));
      // A lit ayah on the printed page glows, letters and all, with no box behind its words.
      const halo = (id: string) =>
        StyleSheet.flatten(within(screen.getByTestId(`mushaf-word-surface-${id}`)).getAllByText(/./)[0]!.props.style)?.textShadowRadius;
      const surface = (id: string) => StyleSheet.flatten(screen.getByTestId(`mushaf-word-surface-${id}`).props.style)?.backgroundColor;
      expect(halo('2:3:1')).toBeGreaterThan(0);
      expect(surface('2:3:1')).toBe('transparent');
      expect(halo('2:4:1')).toBeFalsy();
    });
  });

  describe('the Recited ayah', () => {
    const word = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
    const letters = (id: string) => StyleSheet.flatten(within(screen.getByTestId(id)).getAllByText(/./)[0]!.props.style);

    it('glows when reflowed, letters and all, and wins over the selection', async () => {
      await render(wrap(<FreeroamPage {...props} playingVerseKey="2:3" selectedVerseKey="2:3" zoom={1.6} />));
      const lit = word('freeroam-word-2:3:2').backgroundColor;
      expect(lit).toBeTruthy();
      expect(letters('freeroam-word-2:3:2').textShadowRadius).toBeGreaterThan(0);
      expect(word('freeroam-word-2:4:1').backgroundColor).toBeUndefined();
      // The selection tint alone looks different from the recitation glow.
      await render(wrap(<FreeroamPage {...props} selectedVerseKey="2:3" zoom={1.6} />));
      expect(word('freeroam-word-2:3:2').backgroundColor).not.toBe(lit);
    });

    it('is a filled box without letter glow when the Glow setting is box', async () => {
      await render(wrap(<FreeroamPage {...props} highlightStyle="box" playingVerseKey="2:3" zoom={1.6} />));
      expect(word('freeroam-word-2:3:2').backgroundColor).toBeTruthy();
      expect(letters('freeroam-word-2:3:2').textShadowRadius).toBeFalsy();
    });

    it('picks out the word being said when the reciter is timed word by word', async () => {
      usePlayer.setState({ verseKey: '2:3', word: 2 });
      try {
        await render(wrap(<FreeroamPage {...props} playingVerseKey="2:3" zoom={1.6} />));
        // The whole ayah keeps its soft band...
        expect(word('freeroam-word-2:3:1').backgroundColor).toBe(word('freeroam-word-2:3:2').backgroundColor);
        // ...and only the word being said glows.
        expect(letters('freeroam-word-2:3:2').textShadowRadius).toBeGreaterThan(0);
        expect(letters('freeroam-word-2:3:1').textShadowRadius).toBeFalsy();
        expect(letters('freeroam-word-2:3:2').color).not.toBe(letters('freeroam-word-2:3:1').color);
      } finally {
        usePlayer.setState({ verseKey: null, word: null });
      }
    });

    it('lights on the fixed page too', async () => {
      await render(wrap(<FreeroamPage {...props} playingVerseKey="2:3" zoom={1} />));
      // A lit ayah on the printed page glows, letters and all, with no box behind its words.
      const halo = (id: string) =>
        StyleSheet.flatten(within(screen.getByTestId(`mushaf-word-surface-${id}`)).getAllByText(/./)[0]!.props.style)?.textShadowRadius;
      const surface = (id: string) => StyleSheet.flatten(screen.getByTestId(`mushaf-word-surface-${id}`).props.style)?.backgroundColor;
      expect(halo('2:3:1')).toBeGreaterThan(0);
      expect(surface('2:3:1')).toBe('transparent');
      expect(halo('2:4:1')).toBeFalsy();
    });
  });
});

describe('FreeroamPage zoom extremes', () => {
  it('shrinks the printed page in the overview so several fit on screen', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={0.5} />));
    expect(screen.getByTestId(`line-${PAGE}:1`)).toBeTruthy();
    const block = screen.getByTestId(`freeroam-fixed-block-${PAGE}`);
    expect(StyleSheet.flatten(block.props.style).height).toBe(Math.round(Math.round(390 * 1.5) * 0.5));
  });

  it('sets each reflowed line on a faint rule', async () => {
    await render(wrap(<FreeroamPage {...props} zoom={2} />));
    const line = screen.getAllByTestId(/^freeroam-line-/)[0];
    expect(StyleSheet.flatten(line.props.style).borderBottomWidth).toBeGreaterThan(0);
  });
});

describe('FreeroamPage while its words load', () => {
  it('shows faint ruled lines in place of the page', async () => {
    (useVersesByPage as jest.Mock).mockReturnValue({ data: undefined, isLoading: true });
    await render(wrap(<FreeroamPage {...props} zoom={1} />));
    expect(screen.getByTestId('freeroam-page-skeleton')).toBeTruthy();
    expect(screen.getByTestId(`freeroam-divider-${PAGE}`)).toBeTruthy();
  });
});

