import { render, screen, within } from '@testing-library/react-native';
import type { Verse } from '../../../api/types';
import { DhikrPage } from '../DhikrPage';
import type { HisnItem } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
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
