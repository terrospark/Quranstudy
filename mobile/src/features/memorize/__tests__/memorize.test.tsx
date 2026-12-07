import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Dimensions } from 'react-native';
import { withRepeat } from 'react-native-reanimated';
import { api } from '../../../api/client';
import type { Chapter, HifzSummary, Juz } from '../../../api/types';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { waitFor } from '../../../test-utils/waitFor';
import { QuranSky, STAR_FLOOR, starColour, starOpacity } from '../QuranSky';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import type { StarState } from '../sky';
import { starLayout } from '../sky';
import { SurahGrid, gridColumns, juzFor } from '../SurahGrid';
import { TargetCard } from '../TargetCard';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/client', () => {
  class ApiError extends Error {
    status: number;
    code?: string;
    constructor(status: number, code?: string, message?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { api: jest.fn(), ApiError };
});
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), warn: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useIsActive: () => true,
  useGlassOn: () => false,
}));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return { ...actual, withRepeat: jest.fn(actual.withRepeat) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrap = (ui: ReactNode) => (
  <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
);

const mulk: Chapter = {
  id: 67,
  nameSimple: 'Al-Mulk',
  nameArabic: 'الملك',
  translatedName: 'The Sovereignty',
  versesCount: 30,
  revelationPlace: 'makkah',
  firstPage: 562,
  bismillahPre: true,
};

const setFontScale = (fontScale: number) => {
  const metrics = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window: metrics, screen: metrics });
};

beforeEach(() => {
  jest.clearAllMocks();
  apiMock.mockReset();
  setFontScale(1);
  qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
});
afterEach(() => qc.clear());

describe('QuranSky', () => {
  const summary: HifzSummary = {
    memorized: 30,
    learning: 0,
    chapters: { 67: { key: 67, learning: 0, memorized: 30, lastReviewedAt: null } },
    juzs: {},
  };

  const layout = async (size = 300) =>
    act(async () =>
      fireEvent(screen.getByTestId('quran-sky'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: size, height: size } },
      }),
    );

  it('calls onSelect with the surah under the tap', async () => {
    const onSelect = jest.fn();
    await render(<QuranSky summary={summary} chapters={[mulk]} onSelect={onSelect} />);
    await layout();
    const s = starLayout()[66];
    await fireEvent.press(screen.getByTestId('quran-sky'), {
      nativeEvent: { locationX: s.x * 300 + 2, locationY: s.y * 300 },
    });
    expect(onSelect).toHaveBeenCalledWith(67);
    onSelect.mockClear();
    await fireEvent.press(screen.getByTestId('quran-sky'), { nativeEvent: { locationX: 2, locationY: 2 } });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('draws 114 stars, lit by the memorized share', async () => {
    await render(<QuranSky summary={summary} chapters={[mulk]} onSelect={jest.fn()} />);
    await layout();
    expect(screen.getAllByTestId(/^star-\d+$/)).toHaveLength(114);
    expect(screen.getByTestId('star-67').props.fillOpacity).toBe(1);
    // Nothing memorized is 0.15 brightness, raised to the contrast floor.
    expect(screen.getByTestId('star-1').props.fillOpacity).toBe(STAR_FLOOR.none);
  });

  it('offers each star to screen readers as a button that opens the surah', async () => {
    const onSelect = jest.fn();
    await render(<QuranSky summary={summary} chapters={[mulk]} onSelect={onSelect} />);
    await layout();
    const star = screen.getByLabelText('Al-Mulk, 30 of 30 ayat memorized');
    await act(async () => fireEvent(star, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } }));
    expect(onSelect).toHaveBeenCalledWith(67);
  });

  it('keeps every star at 3:1 against bg at its floor, in all palettes', () => {
    const states: StarState[] = ['none', 'learning', 'memorized'];
    for (const family of ['noor', 'nightGold', 'paper'] as const) {
      for (const dark of [true, false]) {
        const j = palette(family, dark);
        for (const state of states) {
          const drawn = blend(withAlpha(starColour(j, state), starOpacity(state, 0.15)), j.bg);
          expect({ family, dark, state, ok: contrast(drawn, j.bg) >= 3 }).toEqual({ family, dark, state, ok: true });
        }
      }
    }
  });

  it('keeps states apart: memorized is brighter than the floor', () => {
    expect(starOpacity('memorized', 1)).toBe(1);
    expect(starOpacity('none', 0.15)).toBeLessThan(1);
  });

  it('does not loop and keeps one accessible mark per surah', async () => {
    await render(<QuranSky summary={summary} chapters={[mulk]} onSelect={jest.fn()} />);
    await layout();
    expect(withRepeat).not.toHaveBeenCalled();
    expect(screen.getAllByTestId(/^star-\d+$/, { includeHiddenElements: true })).toHaveLength(114);
  });
});

describe('TargetCard', () => {
  const answer = (target: unknown) =>
    apiMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/v1/content/chapters')) return { chapters: [] };
      if (path === '/v1/learners/l1/hifz/target') return target;
      throw new Error(`unexpected ${path}`);
    });

  it('shows the scope, progress and "On pace"', async () => {
    answer({
      target: { scope: 'juz', juz: 30, weekly_pace: 10 },
      progress: { total: 564, memorized: 3, this_week: 12, pace_status: 'on_pace' },
    });
    await render(wrap(<TargetCard learnerId="l1" />));
    await waitFor(() =>
      expect(screen.getByText(`${copy.targetJuz(30)} · ${copy.ofAyat(3, 564)} · ${copy.journeyOnPace}`)).toBeTruthy(),
    );
    expect(screen.getByText(copy.targetLabelTitle)).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: copy.targetProgress(copy.targetJuz(30)) });
    expect(progress.props.accessibilityValue).toEqual({ min: 0, max: 564, now: 3 });
  });

  it('shows how far behind this week', async () => {
    answer({
      target: { scope: 'juz', juz: 30, weekly_pace: 10 },
      progress: { total: 564, memorized: 3, this_week: 4, pace_status: 'behind' },
    });
    await render(wrap(<TargetCard learnerId="l1" />));
    await waitFor(() =>
      expect(screen.getByText(`${copy.targetJuz(30)} · ${copy.ofAyat(3, 564)} · ${copy.targetBehind(6)}`)).toBeTruthy(),
    );
  });

  it('has no pace part without a weekly pace', async () => {
    answer({
      target: { scope: 'juz', juz: 30 },
      progress: { total: 564, memorized: 3, this_week: 0, pace_status: null },
    });
    await render(wrap(<TargetCard learnerId="l1" />));
    await waitFor(() => expect(screen.getByText(`${copy.targetJuz(30)} · ${copy.ofAyat(3, 564)}`)).toBeTruthy());
  });

  it('without a target, opens the target sheet to set one', async () => {
    answer({ target: null, progress: null });
    await render(wrap(<TargetCard learnerId="l1" />));
    await waitFor(() => expect(screen.getByText(copy.setTargetBody)).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(copy.setTarget) }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/memorize/target', params: { id: 'l1' } });
  });

  it('shows its own error with a retry', async () => {
    apiMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/v1/content/chapters')) return { chapters: [] };
      throw new Error('Target unavailable');
    });
    await render(wrap(<TargetCard learnerId="l1" />));
    await waitFor(() => expect(screen.getByText(copy.errorMemorize)).toBeTruthy());
    expect(screen.getByRole('button', { name: copy.retry })).toBeTruthy();
  });
});

describe('SurahGrid', () => {
  it('finds the juz of an ayah from the juz verse ranges', () => {
    const juzs: Juz[] = [
      { number: 1, verseMapping: { 1: '1-7', 2: '1-141' } },
      { number: 2, verseMapping: { 2: '142-252' } },
    ];
    expect(juzFor(juzs, 2, 141)).toBe(1);
    expect(juzFor(juzs, 2, 142)).toBe(2);
    expect(juzFor(juzs, 3, 1)).toBe(0);
  });

  const hifz = (ayahs: unknown[]) => ({ ayahs });
  const cell = (n: number, status: string) => copy.ayahCell(n, copy.hifzStatus(status));
  const grid = <SurahGrid learnerId="l1" chapter={67} versesCount={30} juzOf={() => 29} />;

  it('cycles a new ayah to learning, posts it and ticks', async () => {
    let posted: unknown = null;
    // A fake server that keeps what was posted, so the refetch after success agrees.
    let rows: unknown[] = [];
    apiMock.mockImplementation(async (_path: string, init?: { method?: string; body?: unknown }) => {
      if (init?.method === 'POST') {
        posted = init.body;
        rows = [{ verse_key: '67:3', chapter: 67, juz: 29, status: 'learning' }];
        return {};
      }
      return hifz(rows);
    });
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'new'))).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(cell(3, 'new')));
    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted).toMatchObject({ status: 'learning', items: [{ verse_key: '67:3', juz: 29 }] });
    expect(haptics.tick).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'learning'))).toBeTruthy());
  });

  it('never posts an ayah whose juz is unknown', async () => {
    apiMock.mockResolvedValue(hifz([]));
    await render(wrap(<SurahGrid learnerId="l1" chapter={67} versesCount={30} juzOf={() => 0} />));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'new'))).toBeTruthy());
    apiMock.mockClear();
    await fireEvent.press(screen.getByLabelText(cell(3, 'new')));
    await act(async () => {});
    expect(apiMock).not.toHaveBeenCalled();
    expect(haptics.warn).toHaveBeenCalled();
    expect(haptics.tick).not.toHaveBeenCalled();
    expect(screen.getByLabelText(cell(3, 'new'))).toBeTruthy();
  });

  it('reverts the cell when the change fails', async () => {
    let reject!: (e: Error) => void;
    apiMock.mockImplementation(async (_path: string, init?: { method?: string }) => {
      if (init?.method === 'POST') return new Promise((_, r) => (reject = r));
      return hifz([{ verse_key: '67:3', chapter: 67, juz: 29, status: 'learning' }]);
    });
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'learning'))).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(cell(3, 'learning')));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'memorized'))).toBeTruthy());
    await act(async () => reject(new Error('offline')));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'learning'))).toBeTruthy());
  });

  it('wraps to fewer columns at font scale 1.6', async () => {
    apiMock.mockResolvedValue(hifz([]));
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByTestId('surah-grid')).toBeTruthy());
    const firstRow = () => within(screen.getAllByTestId('surah-grid-row')[0]).getAllByRole('button');
    expect(firstRow()).toHaveLength(gridColumns(350, 1));

    setFontScale(1.6);
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByTestId('surah-grid')).toBeTruthy());
    expect(gridColumns(350, 1.6)).toBeLessThan(gridColumns(350, 1));
    expect(firstRow()).toHaveLength(gridColumns(350, 1.6));
  });

  it('says in words what a tap will do', async () => {
    apiMock.mockResolvedValue(hifz([{ verse_key: '67:3', chapter: 67, juz: 29, status: 'learning' }]));
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'learning'))).toBeTruthy());
    expect(screen.getByLabelText(cell(3, 'learning')).props.accessibilityHint).toBe(copy.ayahCellHint(copy.hifzStatus('memorized')));
    expect(screen.getByLabelText(cell(4, 'new')).props.accessibilityHint).toBe(copy.ayahCellHint(copy.hifzStatus('learning')));
  });

  it('marks learning and memorized ayat with a sign as well as colour', async () => {
    apiMock.mockResolvedValue(
      hifz([
        { verse_key: '67:3', chapter: 67, juz: 29, status: 'learning' },
        { verse_key: '67:4', chapter: 67, juz: 29, status: 'memorized' },
      ]),
    );
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'learning'))).toBeTruthy());
    expect(within(screen.getByLabelText(cell(3, 'learning'))).getByTestId('ayah-mark-learning')).toBeTruthy();
    expect(within(screen.getByLabelText(cell(4, 'memorized'))).getByTestId('ayah-mark-memorized')).toBeTruthy();
    expect(within(screen.getByLabelText(cell(5, 'new'))).queryByTestId(/^ayah-mark/)).toBeNull();
  });

  it('keeps every cell at 48 points or more, down to a 320 point screen at twice the text size', async () => {
    apiMock.mockResolvedValue(hifz([]));
    Dimensions.set({ window: { width: 320, height: 640, scale: 2, fontScale: 2 } });
    try {
      await render(wrap(grid));
      await waitFor(() => expect(screen.getByLabelText(cell(1, 'new'))).toBeTruthy());
      const style = screen.getByLabelText(cell(1, 'new')).props.style as { width: number; height: number }[];
      const size = Object.assign({}, ...[style].flat(3)) as { width: number; height: number };
      expect(size.width).toBeGreaterThanOrEqual(48);
      expect(size.height).toBeGreaterThanOrEqual(48);
    } finally {
      setFontScale(1);
    }
  });

  it('labels the loading state through copy', async () => {
    apiMock.mockReturnValue(new Promise(() => {}));
    await render(wrap(grid));
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
  });

  it('shows its own error with a retry when the hifz list fails', async () => {
    apiMock.mockRejectedValue(new Error('Hifz unavailable'));
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByText(copy.errorMemorize)).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
