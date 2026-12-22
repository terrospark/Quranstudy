import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { Verse, Word } from '../../../api/types';
import { copy } from '../../../copy';
import { BASMALA_QCF_GLYPHS } from '../../reader/basmala';
import { QuranPart } from '../QuranPart';

// The Quran is never typed into a test: words are placeholders standing for what QF returns.
const word = (key: string, position: number, end = false): Word =>
  ({
    position,
    location: `${key}:${position}`,
    charType: end ? 'end' : 'word',
    textUthmani: end ? `end-${key}` : `w${position}-${key}`,
    translation: { text: `gloss ${position}` },
    transliteration: { text: end ? `marker-${key}` : `t${position}` },
  }) as Word;

const verse = (chapter: number, n: number, words: number): Verse =>
  ({
    verseKey: `${chapter}:${n}`,
    verseNumber: n,
    words: [...Array.from({ length: words }, (_, i) => word(`${chapter}:${n}`, i + 1)), word(`${chapter}:${n}`, words + 1, true)],
    translations: [{ resourceId: 20, resourceName: 'Saheeh International', text: `Meaning of ${chapter}:${n}<sup foot_note=1>1</sup>` }],
  }) as unknown as Verse;

type Range = { data?: Verse[]; isError?: boolean; refetch?: () => void };
let mockRange: (chapter: number, from: number, to: number) => Range = () => ({});
const mockCalls: unknown[][] = [];
jest.mock('../../../api/queries', () => ({
  useVerseRange: (...args: [number, number, number]) => {
    mockCalls.push(args);
    if (args[0] === 1 && args[1] === 1) return { data: args[2] ? [{ ...verse(1, 1, 4), textUthmani: 'spoken-1:1' }] : undefined };
    return mockRange(...args);
  },
}));

// Records what the Mushaf is asked to draw; the real component is tested in features/teacher.
const mockDrawn: Verse[] = [];
jest.mock('../../teacher/MushafAyah', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MushafAyah: ({ verse: v, size }: { verse: Verse; size: number }) => {
      mockDrawn.push(v);
      return (
        <Text testID={`mushaf-ayah-${v.verseKey}`} accessibilityHint={String(size)}>
          {v.words.map((w) => w.textUthmani).join(' ')}
        </Text>
      );
    },
  };
});

// The page 1 QCF font, as the reader's basmala test stands it in: loaded or not.
let mockFontLoaded = false;
const mockFontAsked: unknown[][] = [];
jest.mock('../../reader/qcfFont', () => ({
  ...jest.requireActual('../../reader/qcfFont'),
  useQcfPageFont: (page: number, enabled: boolean) => {
    mockFontAsked.push([page, enabled]);
    return enabled && mockFontLoaded ? `QCF2P00${page}` : null;
  },
}));

beforeEach(() => {
  mockFontLoaded = false;
  mockFontAsked.length = 0;
  mockDrawn.length = 0;
  mockCalls.length = 0;
});

describe('a whole ayah', () => {
  beforeEach(() => {
    mockRange = (c, from) => ({ data: [verse(c, from, 10)] });
  });

  it('draws 2:255 from the Mushaf with its QF meaning, footnote markup hidden', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 255, to: 255 }} />);
    expect(mockCalls[0]).toEqual([2, 255, 255]);
    expect(screen.getByTestId('mushaf-ayah-2:255').props.accessibilityHint).toBe('28');
    expect(mockDrawn[0]!.words).toHaveLength(11); // every word and the end-of-ayah marker
    expect(screen.getByText('Meaning of 2:255')).toBeTruthy();
    expect(screen.getByText(copy.adhkar.quranLabel('2:255'))).toBeTruthy();
    expect(screen.queryByText(copy.adhkar.wholeAyahMeaning('2:255'))).toBeNull();
  });

  it('gives the transliteration of its words only, never of the end marker', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 255, to: 255 }} />);
    expect(screen.getByText('t1 t2 t3 t4 t5 t6 t7 t8 t9 t10')).toBeTruthy();
    expect(screen.queryByText(/marker/)).toBeNull();
  });

  it('hides the transliteration and the meaning when asked', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 255, to: 255 }} showTranslit={false} showMeaning={false} />);
    expect(screen.getByTestId('mushaf-ayah-2:255')).toBeTruthy();
    expect(screen.queryByText(/^t1/)).toBeNull();
    expect(screen.queryByText('Meaning of 2:255')).toBeNull();
  });

  it('labels a passage with its range and draws each ayah in order', async () => {
    mockRange = (c, from, to) => ({ data: Array.from({ length: to - from + 1 }, (_, i) => verse(c, from + i, 6)) });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 285, to: 286 }} />);
    expect(screen.getByText(copy.adhkar.quranLabel('2:285–286'))).toBeTruthy();
    expect(mockDrawn.map((v) => v.verseKey)).toEqual(['2:285', '2:286']);
    expect(screen.getByText('Meaning of 2:286')).toBeTruthy();
  });
});

describe('a fragment', () => {
  it('draws only words 5..12 of 2:201, in order, without the end marker', async () => {
    mockRange = (c, from) => ({ data: [verse(c, from, 20)] });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 201, to: 201, fromWord: 5, toWord: 12 }} />);
    expect(mockDrawn[0]!.verseKey).toBe('2:201');
    expect(mockDrawn[0]!.words.map((w) => w.position)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
    expect(mockDrawn[0]!.words.some((w) => w.charType === 'end')).toBe(false);
    expect(screen.getByText(copy.adhkar.wholeAyahMeaning('2:201'))).toBeTruthy();
    expect(screen.getByText('t5 t6 t7 t8 t9 t10 t11 t12')).toBeTruthy();
  });

  it('keeps the end marker when the span reaches the last word', async () => {
    mockRange = (c, from) => ({ data: [verse(c, from, 12)] });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 201, to: 201, fromWord: 5, toWord: 12 }} />);
    const words = mockDrawn[0]!.words;
    expect(words.map((w) => w.position)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(words.at(-1)!.charType).toBe('end');
    // Words 1..4 are left out, so the meaning shown is still the whole ayah's.
    expect(screen.getByText(copy.adhkar.wholeAyahMeaning('2:201'))).toBeTruthy();
  });

  it('runs across ayat: from word 12 of 43:13 to the end of 43:14', async () => {
    mockRange = (c, from, to) => ({ data: [verse(c, from, 16), verse(c, to, 9)] });
    await render(<QuranPart part={{ kind: 'quran', chapter: 43, from: 13, to: 14, fromWord: 12 }} />);
    expect(mockCalls[0]).toEqual([43, 13, 14]);
    expect(screen.getByText(copy.adhkar.quranLabel('43:13–14'))).toBeTruthy();
    expect(mockDrawn.map((v) => v.verseKey)).toEqual(['43:13', '43:14']);
    expect(mockDrawn[0]!.words.map((w) => w.position)).toEqual([12, 13, 14, 15, 16, 17]);
    expect(mockDrawn[1]!.words.map((w) => w.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(screen.getByText(copy.adhkar.wholeAyahMeaning('43:13'))).toBeTruthy();
    expect(screen.queryByText(copy.adhkar.wholeAyahMeaning('43:14'))).toBeNull();
    expect(screen.getByText('t12 t13 t14 t15 t16')).toBeTruthy();
  });

  it('stops at toWord on the last ayah of a span', async () => {
    mockRange = (c, from, to) => ({ data: [verse(c, from, 8), verse(c, to, 9)] });
    await render(<QuranPart part={{ kind: 'quran', chapter: 3, from: 4, to: 5, fromWord: 3, toWord: 4 }} />);
    expect(mockDrawn[0]!.words.map((w) => w.position)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(mockDrawn[1]!.words.map((w) => w.position)).toEqual([1, 2, 3, 4]);
    expect(screen.getByText(copy.adhkar.wholeAyahMeaning('3:4'))).toBeTruthy();
    expect(screen.getByText(copy.adhkar.wholeAyahMeaning('3:5'))).toBeTruthy();
  });
});

describe('when the Quran cannot be shown', () => {
  it('quran part error shows retry, no text', async () => {
    const refetch = jest.fn();
    mockRange = () => ({ isError: true, refetch });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 255, to: 255 }} />);
    const panel = within(screen.getByTestId('quran-part'));
    expect(panel.getByText(copy.adhkar.quranError)).toBeTruthy();
    expect(mockDrawn).toHaveLength(0);
    expect(panel.queryByText(/Meaning of/)).toBeNull();
    await fireEvent.press(panel.getByRole('button', { name: copy.adhkar.retry }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner and no text while loading', async () => {
    mockRange = () => ({});
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 255, to: 255 }} />);
    expect(screen.getByTestId('quran-part-loading')).toBeTruthy();
    expect(mockDrawn).toHaveLength(0);
    expect(screen.queryByText(/Meaning of|^t1/)).toBeNull();
  });

  it('treats an answer missing an ayah of the range as an error, drawing none of it', async () => {
    mockRange = (c, from) => ({ data: [verse(c, from, 6)], refetch: jest.fn() });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 285, to: 286 }} />);
    expect(screen.getByText(copy.adhkar.quranError)).toBeTruthy();
    expect(mockDrawn).toHaveLength(0);
  });

  it('treats a fragment that matches no word as an error, not a blank panel', async () => {
    mockRange = (c, from) => ({ data: [verse(c, from, 4)], refetch: jest.fn() });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 201, to: 201, fromWord: 5, toWord: 12 }} />);
    expect(screen.getByText(copy.adhkar.quranError)).toBeTruthy();
    expect(mockDrawn).toHaveLength(0);
  });

  it('treats a fragment that runs past the ayah\u2019s last word as an error, not a quietly shorter passage', async () => {
    mockRange = (c, from) => ({ data: [verse(c, from, 6)], refetch: jest.fn() });
    await render(<QuranPart part={{ kind: 'quran', chapter: 2, from: 201, to: 201, fromWord: 3, toWord: 7 }} />);
    expect(screen.getByText(copy.adhkar.quranError)).toBeTruthy();
    expect(mockDrawn).toHaveLength(0);
  });
});

describe('only the words the build verified', () => {
  // QF can return marks that are not words (a pause, sajdah or rub el hizb sign) as entries of their own.
  const mark = (key: string, position: number, charType: string): Word =>
    ({ position, location: `${key}:${position}`, charType, textUthmani: `${charType}-${position}`, transliteration: { text: `m${position}` } }) as Word;
  const marked = (c: number, n: number): Verse => {
    const key = `${c}:${n}`;
    return {
      ...verse(c, n, 0),
      words: [word(key, 1), word(key, 2), mark(key, 3, 'pause'), word(key, 4), word(key, 5), mark(key, 6, 'sajdah'), word(key, 7, true)],
    } as Verse;
  };
  beforeEach(() => {
    mockRange = (c, from) => ({ data: [marked(c, from)] });
  });

  it('draws the words of the span and no other mark, counting the span by QF word positions', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 9, from: 1, to: 1, fromWord: 2, toWord: 4 }} />);
    expect(mockDrawn[0]!.words.map((w) => w.position)).toEqual([2, 4]);
    expect(screen.getByText('t2 t4')).toBeTruthy();
  });

  it('keeps the end marker when the span reaches the last word, though a mark follows it', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 9, from: 1, to: 1, fromWord: 4, toWord: 5 }} />);
    expect(mockDrawn[0]!.words.map((w) => w.charType)).toEqual(['word', 'word', 'end']);
  });

  it('draws a whole ayah as its words and its end marker', async () => {
    await render(<QuranPart part={{ kind: 'quran', chapter: 9, from: 1, to: 1 }} />);
    expect(mockDrawn[0]!.words.map((w) => w.position)).toEqual([1, 2, 4, 5, 7]);
    expect(screen.queryByText(/m3|m6/)).toBeNull();
  });
});


describe('with the basmala before a surah', () => {
  const ikhlas = { kind: 'quran', chapter: 112, from: 1, to: 4 } as const;
  beforeEach(() => {
    mockRange = (c, from, to) => ({ data: Array.from({ length: to - from + 1 }, (_, i) => verse(c, from + i, 4)) });
  });
  const basmala = () => within(screen.getByTestId('quran-part')).getByTestId('quran-basmala');

  it('draws it inside the surah\u2019s Quran frame, above the first ayah, with the reader\u2019s page 1 glyphs', async () => {
    mockFontLoaded = true;
    await render(<QuranPart part={ikhlas} basmala />);
    expect(mockFontAsked).toContainEqual([1, true]);
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('QCF2P001');
    expect(basmala().props.children).toBe(BASMALA_QCF_GLYPHS);
    expect(basmala().props.accessibilityLabel).toBe('spoken-1:1');
    expect(basmala().props.accessibilityLanguage).toBe('ar');
    expect(screen.getByTestId('mushaf-ayah-112:1')).toBeTruthy();
  });

  it('falls back as the reader does: the fetched words of 1:1 in the bundled Hafs face until the font is on the phone', async () => {
    await render(<QuranPart part={ikhlas} basmala />);
    expect(StyleSheet.flatten(basmala().props.style).fontFamily).toBe('UthmanicHafs');
    expect(basmala().props.children).toBe('w1-1:1 w2-1:1 w3-1:1 w4-1:1');
  });

  it('is not drawn while the surah loads or when it fails, so the frame never shows half a passage', async () => {
    mockRange = () => ({});
    await render(<QuranPart part={ikhlas} basmala />);
    expect(screen.queryByTestId('quran-basmala')).toBeNull();
    mockRange = () => ({ isError: true, refetch: jest.fn() });
    await render(<QuranPart part={ikhlas} basmala />);
    expect(screen.queryByTestId('quran-basmala')).toBeNull();
  });

  it('is not drawn, nor its font asked for, without the basmala prop', async () => {
    await render(<QuranPart part={ikhlas} />);
    expect(screen.queryByTestId('quran-basmala')).toBeNull();
    expect(mockFontAsked.some(([, enabled]) => enabled)).toBe(false);
  });
});
