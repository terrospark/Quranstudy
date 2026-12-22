import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { Verse } from '../../../api/types';
import { copy } from '../../../copy';
import { useInterfaceLanguage } from '../../../i18n/store';
import { DhikrPage, SourceNote } from '../DhikrPage';
import type { HisnItem } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../reader/qcfFont', () => ({
  ...jest.requireActual('../../reader/qcfFont'),
  useQcfPageFont: () => null,
}));

// Placeholder words stand for what QF returns; the Quran is never typed into a test.
const mockVerse = (c: number, n: number) =>
  ({
    verseKey: `${c}:${n}`,
    verseNumber: n,
    words: [1, 2].map((p) => ({ position: p, location: `${c}:${n}:${p}`, charType: 'word', textUthmani: `w${p}` })),
    translations: [],
  }) as unknown as Verse;
jest.mock('../../../api/queries', () => ({
  useVerseRange: (c: number, from: number, to: number) => ({
    data: Array.from({ length: to - from + 1 }, (_, i) => mockVerse(c, from + i)),
  }),
  useChapters: () => ({ data: [] }),
}));
jest.mock('../../teacher/MushafAyah', () => {
  const { Text } = jest.requireActual('react-native');
  return { MushafAyah: ({ verse }: { verse: Verse }) => <Text testID={`mushaf-ayah-${verse.verseKey}`}>{verse.verseKey}</Text> };
});

const page = (item: HisnItem) => (
  <DhikrPage item={item} slot={null} taps={0} onTap={() => {}} showTranslit showMeaning />
);

describe('a dhikr that recites surahs', () => {
  const item: HisnItem = {
    id: 1,
    count: 3,
    parts: [
      { kind: 'text', ar: 'نص', en: 'Before', translit: null },
      { kind: 'basmala' },
      { kind: 'quran', chapter: 112, from: 1, to: 4 },
      { kind: 'basmala' },
      { kind: 'quran', chapter: 113, from: 1, to: 5 },
    ],
  };

  it('draws each basmala inside the frame of the surah it opens, never as the du’a’s text', async () => {
    await render(page(item));
    const panels = screen.getAllByTestId('quran-part');
    expect(panels).toHaveLength(2);
    for (const panel of panels) expect(within(panel).getAllByTestId('quran-basmala')).toHaveLength(1);
    expect(within(panels[0]!).getByTestId('mushaf-ayah-112:1')).toBeTruthy();
    expect(within(panels[1]!).getByTestId('mushaf-ayah-113:1')).toBeTruthy();
    expect(screen.getAllByTestId('quran-basmala')).toHaveLength(2);
    // Only the book's own line is drawn in the du'a face.
    expect(screen.getAllByTestId('dhikr-arabic')).toHaveLength(1);
  });

  it('leaves a surah the book gives without a basmala as it was', async () => {
    await render(page({ id: 2, count: 1, parts: [{ kind: 'quran', chapter: 2, from: 255, to: 255 }] }));
    expect(screen.getByTestId('quran-part')).toBeTruthy();
    expect(screen.queryByTestId('quran-basmala')).toBeNull();
  });

  it('frames a basmala with no surah after it on its own, still as Mushaf', async () => {
    await render(page({ id: 3, count: 1, parts: [{ kind: 'basmala' }, { kind: 'text', ar: 'نص', en: 'After', translit: null }] }));
    const frame = screen.getByTestId('quran-basmala-panel');
    expect(within(frame).getByTestId('quran-basmala')).toBeTruthy();
    expect(screen.queryByTestId('quran-part')).toBeNull();
  });
});

describe('a part the book gives no Arabic for', () => {
  const item: HisnItem = {
    id: 2,
    count: 1,
    parts: [
      { kind: 'text', ar: '', en: 'A note on how often to recite.', translit: null },
      { kind: 'quran', chapter: 112, from: 1, to: 4 },
      { kind: 'text', ar: 'نص', en: '', translit: null },
    ],
  };

  it('shows the note alone, with no empty Arabic line', async () => {
    await render(page(item));
    expect(screen.getAllByTestId('dhikr-arabic')).toHaveLength(1);
    expect(screen.getAllByTestId('dhikr-meaning')).toHaveLength(1);
    expect(screen.getByText('A note on how often to recite.')).toBeTruthy();
  });

  it('draws nothing for it when the meaning is hidden', async () => {
    await render(<DhikrPage item={item} slot={null} taps={0} onTap={() => {}} showTranslit showMeaning={false} />);
    expect(screen.getAllByTestId('dhikr-text-part')).toHaveLength(1);
    expect(screen.queryByTestId('dhikr-meaning')).toBeNull();
  });
});

describe('the page’s ornament', () => {
  const item: HisnItem = { id: 9001, repeat: 1, parts: [{ kind: 'text', ar: 'سُبْحَانَ اللَّهِ', translit: 'Subhan Allah', en: 'Glory is to Allah.' }] } as unknown as HisnItem;
  const hidden = { includeHiddenElements: true };

  it('crowns the leaf and tools its corners without taking a touch or a screen reader’s attention', async () => {
    await render(page(item));
    const crest = screen.getByTestId('dhikr-crest', hidden);
    const corners = screen.getByTestId('dhikr-corners', hidden);
    expect(crest.props.pointerEvents).toBe('none');
    expect(corners.props.pointerEvents).toBe('none');
    expect(corners.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByTestId('dhikr-crest')).toBeNull();
    expect(screen.queryByTestId('dhikr-corners')).toBeNull();
  });

  it('leaves the text and the counter as they were', async () => {
    await render(page(item));
    expect(screen.getAllByTestId('dhikr-text-part')).toHaveLength(1);
    expect(screen.getByTestId('adhkar-counter')).toBeTruthy();
  });
});

beforeEach(() => useInterfaceLanguage.setState({ account: 'en', byLearner: {} }));

describe('how long text sits on the leaf', () => {
  // Placeholders for the book's Arabic: only their length matters here.
  const long = (n: number) => 'w'.repeat(n);
  const one = (ar: string, en: string, translit: string | null = null): HisnItem => ({ id: 7, count: 1, parts: [{ kind: 'text', ar, en, translit }] });
  const align = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

  it('centres a short dhikr', async () => {
    await render(page(one('short', 'Glory is to Allah.', 'Subhan Allah')));
    for (const id of ['dhikr-arabic', 'dhikr-meaning', 'dhikr-translit']) expect(align(id).textAlign).toBe('center');
  });

  it('aligns a long dhikr by language: Arabic to the right, English and transliteration to the left', async () => {
    await render(page(one(long(200), long(300), long(200))));
    expect(align('dhikr-arabic')).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
    expect(align('dhikr-meaning')).toMatchObject({ textAlign: 'auto', writingDirection: 'ltr' });
    expect(align('dhikr-translit')).toMatchObject({ textAlign: 'auto', writingDirection: 'ltr' });
  });

  it('keeps the Arabic centred when only the hidden meaning was long', async () => {
    await render(<DhikrPage item={one('short', long(400))} slot={null} taps={0} onTap={() => {}} showTranslit showMeaning={false} />);
    expect(align('dhikr-arabic').textAlign).toBe('center');
  });

  it('keeps long Arabic on the right whichever way the interface reads', async () => {
    for (const code of ['en', 'ar'] as const) {
      useInterfaceLanguage.setState({ account: code, byLearner: {} });
      const { unmount } = await render(page(one(long(200), long(300))));
      // An English screen needs the far edge named; an Arabic screen already starts on the right.
      expect(align('dhikr-arabic').textAlign).toBe(code === 'en' ? 'right' : 'auto');
      expect(align('dhikr-arabic').writingDirection).toBe('rtl');
      expect(align('dhikr-meaning').writingDirection).toBe('ltr');
      await unmount();
    }
  });

  it('draws a bracketed second line as its own smaller, muted line, still in its brackets', async () => {
    await render(page(one('short', 'Glory is to Allah.\n(an aside)', 'Subhan Allah\n(a sound aside)')));
    expect(screen.getByTestId('dhikr-meaning').props.children).toBe('Glory is to Allah.');
    const note = screen.getByTestId('dhikr-meaning-note');
    expect(note.props.children).toBe('(an aside)');
    expect(screen.getByTestId('dhikr-translit').props.children).toBe('Subhan Allah');
    expect(screen.getByTestId('dhikr-translit-note').props.children).toBe('(a sound aside)');
    expect(StyleSheet.flatten(note.props.style).fontSize).toBeLessThan(StyleSheet.flatten(screen.getByTestId('dhikr-meaning').props.style).fontSize!);
  });

  it('draws no aside line when there is none', async () => {
    await render(page(one('short', 'Glory is to Allah.')));
    expect(screen.queryByTestId('dhikr-meaning-note')).toBeNull();
  });
});

describe('the source under a dhikr, by length', () => {
  const sourceStyle = () => StyleSheet.flatten(screen.getByTestId('dhikr-source-text').props.style);

  it('centres a short reference', async () => {
    useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
    await render(<SourceNote source={{ en: 'Al-Bukhari 11/113' }} />);
    expect(sourceStyle().textAlign).toBe('center');
  });

  it('aligns a long reference to the left in English and, in the Arabic interface, to the right', async () => {
    useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
    const { unmount } = await render(<SourceNote source={{ en: 'e'.repeat(120), ar: 'a'.repeat(120) }} />);
    expect(sourceStyle()).toMatchObject({ textAlign: 'auto', writingDirection: 'ltr' });
    await unmount();
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
    await render(<SourceNote source={{ en: 'e'.repeat(120), ar: 'a'.repeat(120) }} />);
    expect(sourceStyle()).toMatchObject({ textAlign: 'auto', writingDirection: 'rtl' });
  });
});

describe('the "only" label above the Arabic', () => {
  const one = (slots?: ('morning' | 'evening')[]): HisnItem =>
    ({ id: 11, count: 1, ...(slots ? { slots } : {}), parts: [{ kind: 'text', ar: 'short', en: 'Glory.', translit: null }] }) as unknown as HisnItem;
  const view = (item: HisnItem, slot: 'morning' | 'evening' | null) => (
    <DhikrPage item={item} slot={slot} taps={0} onTap={() => {}} showTranslit showMeaning />
  );

  it('says "Morning only" or "Evening only" on the whole chapter, in text and before the Arabic', async () => {
    const { unmount } = await render(view(one(['morning']), null));
    expect(screen.getByTestId('dhikr-only-slot')).toHaveTextContent(copy.adhkar.onlyMorning);
    expect(copy.adhkar.onlyMorning).toMatch(/morning/i);
    const leaf = screen.getByTestId('dhikr-only-slot').parent!;
    const order = leaf.children.map((c) => (typeof c === 'string' ? '' : (c as { props: { testID?: string } }).props.testID ?? ''));
    expect(order.indexOf('dhikr-only-slot')).toBeLessThan(order.findIndex((t) => t === 'dhikr-text-part'));
    await unmount();
    await render(view(one(['evening']), null));
    expect(screen.getByTestId('dhikr-only-slot')).toHaveTextContent(copy.adhkar.onlyEvening);
  });

  it('is absent when a half is chosen, when the item is for both halves, or when it has no slots', async () => {
    const { unmount } = await render(view(one(['morning']), 'morning'));
    expect(screen.queryByTestId('dhikr-only-slot')).toBeNull();
    await unmount();
    const second = await render(view(one(['morning', 'evening']), null));
    expect(screen.queryByTestId('dhikr-only-slot')).toBeNull();
    await second.unmount();
    await render(view(one(), null));
    expect(screen.queryByTestId('dhikr-only-slot')).toBeNull();
  });
});

describe('the text size', () => {
  const item = (ar: string): HisnItem =>
    ({ id: 21, count: 1, parts: [{ kind: 'text', ar, en: 'Glory is to Allah.\n(an aside)', translit: 'Subhan Allah' }] }) as unknown as HisnItem;
  const sized = (size: 'small' | 'medium' | 'large', i = item('short')) => (
    <DhikrPage item={i} slot={null} taps={0} onTap={() => {}} showTranslit showMeaning textSize={size} />
  );
  const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

  it('sets the Arabic at 22, 26 and 32 points, and the meaning and transliteration grow with it', async () => {
    const seen: Record<string, number[]> = {};
    for (const size of ['small', 'medium', 'large'] as const) {
      const { unmount } = await render(sized(size));
      for (const id of ['dhikr-arabic', 'dhikr-translit', 'dhikr-meaning', 'dhikr-meaning-note']) (seen[id] ??= []).push(flat(id).fontSize as number);
      await unmount();
    }
    expect(seen['dhikr-arabic']).toEqual([22, 26, 32]);
    for (const id of ['dhikr-translit', 'dhikr-meaning', 'dhikr-meaning-note']) {
      expect(seen[id]![0]).toBeLessThan(seen[id]![1]!);
      expect(seen[id]![1]).toBeLessThan(seen[id]![2]!);
    }
    expect(seen['dhikr-meaning']![1]).toBe(18);
  });

  it('is the usual size when none is given', async () => {
    await render(page(item('short')));
    expect(flat('dhikr-arabic').fontSize).toBe(26);
  });

  it('keeps the line height in step, so a taller Arabic never clips', async () => {
    const { unmount } = await render(sized('large'));
    expect(flat('dhikr-arabic').lineHeight).toBeGreaterThanOrEqual(Math.ceil(32 * 2.04));
    await unmount();
  });

  it('centres less text as the text grows: the same Arabic is centred small and by its language large', async () => {
    const ar = 'w'.repeat(100); // between 90 / (32/26) and 90 / (22/26)
    const small = await render(<DhikrPage item={item(ar)} slot={null} taps={0} onTap={() => {}} showTranslit={false} showMeaning={false} textSize="small" />);
    expect(flat('dhikr-arabic').textAlign).toBe('center');
    await small.unmount();
    await render(<DhikrPage item={item(ar)} slot={null} taps={0} onTap={() => {}} showTranslit={false} showMeaning={false} textSize="large" />);
    expect(flat('dhikr-arabic').textAlign).toBe('right');
  });
});
