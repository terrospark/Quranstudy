import { fireEvent, render, screen } from '@testing-library/react-native';
import { ApiError } from '../../../api/errors';
import { useRoot, type RootDetail, type RootForm } from '../../../api/roots';
import { copy } from '../../../copy';
import { RootScreen } from '../RootScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../api/roots', () => ({
  isRootsUnavailable: (e: unknown) => (e as { code?: string } | null)?.code === 'roots_unavailable',
  useRoot: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({
  useChapters: () => ({ data: [{ id: 2, nameSimple: 'Al-Baqarah' }] }),
}));
jest.mock('../RootFormCard', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    RootFormCard: ({ form }: { form: { lemma: string | null } }) => <Text>{`card ${form.lemma}`}</Text>,
  };
});

const form = (lemma: string, keys: string[]): RootForm => ({
  lemma,
  formLabel: 'noun',
  gloss: null,
  count: keys.length,
  occurrences: keys.map((verseKey, i) => ({ location: `${verseKey}:${i + 1}`, verseKey })),
});
const single: RootDetail = { letters: 'كتب', occurrences: 1, meaning: ['to write'], forms: [form('كِتَٰب', ['2:2'])] };
const several: RootDetail = {
  letters: 'كتب',
  occurrences: 4,
  meaning: ['to write', 'book'],
  forms: [form('كِتَٰب', ['2:2', '2:2', '3:7']), form('كَتَبَ', ['98:3'])],
};
const show = (data: RootDetail | undefined, extra: object = {}) =>
  (useRoot as jest.Mock).mockReturnValue({ data, error: null, isPending: false, refetch: jest.fn(), ...extra });

type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null } | string | null;
function words(node: Node | Node[], out: string[] = []): string[] {
  if (node == null) return out;
  if (Array.isArray(node)) node.forEach((n) => words(n, out));
  else if (typeof node === 'string') out.push(node);
  else {
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string') out.push(label);
    (node.children ?? []).forEach((k) => words(k, out));
  }
  return out;
}

describe('RootScreen', () => {
  it('the heading shows the letters and 1 word in 1 ayah for a single occurrence', async () => {
    show(single);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByRole('header', { name: 'ك  ت  ب' })).toBeTruthy();
    expect(screen.getByText('1 word in 1 ayah')).toBeTruthy();
    expect(screen.getByText(copy.rootEveryPlace)).toBeTruthy();
  });

  it('two words in one ayah are counted as one ayah', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootWordsInAyat(4, 3))).toBeTruthy();
  });

  it('sections appear in order: Across the 114 surahs, The N words, In its ayat', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    const seen = words(screen.toJSON() as Node);
    const at = [copy.rootAcrossSurahs, copy.rootTheWords(2), copy.rootInItsAyat].map((s) => seen.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(screen.getAllByRole('header')).toHaveLength(4);
    expect(seen.indexOf('card كِتَٰب')).toBeGreaterThan(at[2]);
  });

  it('no hard-coded English: Back, Occurrences, Forms, Surahs, Go to …, Root meanings come from copy', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByRole('button', { name: copy.readerBack })).toBeTruthy();
    expect(screen.getByLabelText(copy.rootMeanings)).toBeTruthy();
    expect(screen.getByRole('button', { name: `كِتَٰب, ${copy.countTimes(3)}` })).toBeTruthy();
    const allowed = new Set([
      copy.readerBack,
      `‹ ${copy.readerBack}`,
      copy.rootMeanings,
      copy.rootWordsInAyat(4, 3),
      copy.rootEveryPlace,
      copy.rootAcrossSurahs,
      copy.rootAcrossSpoken(3),
      copy.rootTheWords(2),
      copy.rootInItsAyat,
      copy.rootsCredit,
      copy.countTimes(3),
      copy.countTimes(1),
      `كِتَٰب, ${copy.countTimes(3)}`,
      `كَتَبَ, ${copy.countTimes(1)}`,
      'Al-Baqarah · 2',
      `${copy.surahNumber(3)} · 1`,
      `${copy.surahNumber(98)} · 1`,
      'to write',
      'book',
      'card كِتَٰب',
      'card كَتَبَ',
    ]);
    const stray = words(screen.toJSON() as Node).filter((s) => /[A-Za-z]/.test(s) && !allowed.has(s));
    expect(stray).toEqual([]);
  });

  it('the forms heading counts forms and says forms, beside the count of words', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    expect(copy.rootTheWords(2)).toBe('The 2 forms');
    expect(copy.rootTheWords(1)).toBe('The 1 form');
    expect(screen.getByText('The 2 forms')).toBeTruthy();
  });

  describe('a root with many forms', () => {
    const many: RootDetail = {
      letters: 'كتب',
      occurrences: 20,
      meaning: [],
      forms: Array.from({ length: 20 }, (_, i) => form(`form${i + 1}`, [`${i + 1}:1`])),
    };
    const cards = () => screen.queryAllByText(/^card form/).length;

    it('mounts only the first six cards, though every chip is offered', async () => {
      show(many);
      await render(<RootScreen letters="كتب" />);
      expect(cards()).toBe(6);
      expect(screen.getAllByRole('button', { name: /^form\d+, / })).toHaveLength(20);
    });

    it('scrolling near the end mounts six more', async () => {
      show(many);
      await render(<RootScreen letters="كتب" />);
      await fireEvent.scroll(screen.getByTestId('root-list'), {
        nativeEvent: {
          contentOffset: { x: 0, y: 1500 },
          contentSize: { width: 320, height: 2200 },
          layoutMeasurement: { width: 320, height: 640 },
        },
      });
      expect(cards()).toBe(12);
    });

    it('scrolling at the top mounts nothing more', async () => {
      show(many);
      await render(<RootScreen letters="كتب" />);
      await fireEvent.scroll(screen.getByTestId('root-list'), {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 320, height: 2200 },
          layoutMeasurement: { width: 320, height: 640 },
        },
      });
      expect(cards()).toBe(6);
    });

    it('choosing a later form mounts through to it', async () => {
      show(many);
      await render(<RootScreen letters="كتب" />);
      await fireEvent.press(screen.getByRole('button', { name: /^form15, / }));
      expect(screen.getByText('card form15')).toBeTruthy();
      expect(cards()).toBe(15);
    });
  });

  it('the map has one spoken summary, not 114 elements', async () => {
    show(several);
    await render(<RootScreen letters="كتب" />);
    const map = screen.getByTestId('root-map');
    expect(map.props.accessible).toBe(true);
    expect(map.props.accessibilityLabel).toBe(copy.rootAcrossSpoken(3));
    expect(screen.getAllByLabelText(copy.rootAcrossSpoken(3))).toHaveLength(1);
    const labelled = words(map as unknown as Node);
    expect(labelled).toEqual([copy.rootAcrossSpoken(3)]);
    expect(screen.getAllByTestId(/^root-map-bar-/)).toHaveLength(114);
  });

  it('the credit line is shown', async () => {
    show(single);
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootsCredit)).toBeTruthy();
  });

  it('a root with no recorded forms says so from copy', async () => {
    show({ letters: 'كتب', occurrences: 0, meaning: [], forms: [] });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootNoForms)).toBeTruthy();
    expect(screen.getByText(copy.rootNoFormsBody)).toBeTruthy();
    expect(screen.queryByTestId('root-map')).toBeNull();
  });

  it('the unavailable and error states are unchanged', async () => {
    show(undefined, { error: new ApiError(503, 'roots_unavailable') });
    const first = await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.rootsUnavailable)).toBeTruthy();
    expect(screen.queryByText(copy.rootsCredit)).toBeNull();
    await first.unmount();
    show(undefined, { error: new Error('boom') });
    const second = await render(<RootScreen letters="كتب" />);
    expect(screen.getByText(copy.errorWord)).toBeTruthy();
    await second.unmount();
    show(undefined, { error: new ApiError(404, 'not_found', 'No such root') });
    await render(<RootScreen letters="كتب" />);
    expect(screen.getByText('No such root')).toBeTruthy();
  });
});
