import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Dimensions } from 'react-native';
import { api } from '../../../api/client';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { waitFor } from '../../../test-utils/waitFor';
import { blend, contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { statusInk } from '../../../theme/status';
import { stepValue } from '../../family/TargetForm';
import { AyahGrid, ayahColumns, cellLook } from '../AyahGrid';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/client', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message?: string) {
      super(message);
      this.status = status;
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
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrap = (ui: ReactNode) => <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
const cell = (n: number, status: string) => copy.ayahCell(n, copy.hifzStatus(status));
const grid = <AyahGrid learnerId="l1" chapter={67} name="Al-Mulk" versesCount={30} juzOf={() => 29} />;

beforeEach(() => {
  jest.clearAllMocks();
  apiMock.mockReset();
  const metrics = { width: 390, height: 844, scale: 3, fontScale: 1 };
  Dimensions.set({ window: metrics, screen: metrics });
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(() => qc.clear());

describe('AyahGrid', () => {
  it('shows the surah name and every ayah with its state', async () => {
    apiMock.mockResolvedValue({
      ayahs: [
        { verse_key: '67:1', chapter: 67, juz: 29, status: 'memorized' },
        { verse_key: '67:2', chapter: 67, juz: 29, status: 'learning' },
      ],
    });
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByTestId('ayah-grid')).toBeTruthy());
    expect(screen.getByText('Al-Mulk')).toBeTruthy();
    expect(screen.getByLabelText(cell(1, 'memorized'))).toBeTruthy();
    expect(screen.getByLabelText(cell(2, 'learning'))).toBeTruthy();
    expect(screen.getByLabelText(cell(30, 'new'))).toBeTruthy();
    expect(screen.getByTestId('ayah-mark-memorized')).toBeTruthy();
    expect(screen.getByTestId('ayah-mark-learning')).toBeTruthy();
  });

  it('cycles a new ayah to learning and posts it', async () => {
    let posted: unknown = null;
    apiMock.mockImplementation(async (_p: string, init?: { method?: string; body?: unknown }) => {
      if (init?.method === 'POST') {
        posted = init.body;
        return {};
      }
      return { ayahs: [] };
    });
    await render(wrap(grid));
    await waitFor(() => expect(screen.getByLabelText(cell(3, 'new'))).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(cell(3, 'new')));
    await waitFor(() => expect(posted).not.toBeNull());
    expect(posted).toMatchObject({ status: 'learning', items: [{ verse_key: '67:3', juz: 29 }] });
    expect(haptics.tick).toHaveBeenCalled();
  });

  it('keeps seven columns at most and fewer at large text', () => {
    expect(ayahColumns(1000, 1)).toBe(7);
    expect(ayahColumns(318, 2)).toBeLessThan(ayahColumns(318, 1));
    expect(ayahColumns(10, 3)).toBe(1);
  });

  it('colours memorized and learning cells with the shared status colours, readable in every palette', () => {
    for (const family of ['noor', 'nightGold', 'paper'] as const) {
      for (const dark of [true, false]) {
        const j = palette(family, dark);
        const surface = blend(j.card, j.bg);
        const done = cellLook('memorized', surface, j.ink, j.outline);
        expect(done.fill).toBe(statusInk('memorized', surface, 3));
        expect(contrast(done.text, done.fill)).toBeGreaterThanOrEqual(3);
        const learning = cellLook('learning', surface, j.ink, j.outline);
        expect(learning.edge).toBe(statusInk('learning', surface, 3));
        expect(contrast(learning.text, learning.fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('stepValue', () => {
  it('steps within 1..max and starts an unset value', () => {
    expect(stepValue(null, 1, 30)).toBe(1);
    expect(stepValue(null, 1, 114, 67)).toBe(67);
    expect(stepValue(30, 1, 30)).toBe(30);
    expect(stepValue(1, -1, 30)).toBe(1);
    expect(stepValue(5, -1, 30)).toBe(4);
  });
});
