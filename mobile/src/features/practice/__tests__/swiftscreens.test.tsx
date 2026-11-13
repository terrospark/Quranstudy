import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useActiveLearnerId, useChapters } from '../../../api/queries';
import { useReadingStats } from '../../../api/reading';
import type { Chapter, ReadingStats } from '../../../api/types';
import { LengthSheetSwift } from '../swift/LengthSheetSwift';
import { WordsBySurahSwift } from '../swift/WordsBySurahSwift';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useChapters: jest.fn() }));
jest.mock('../../../api/reading', () => ({ ...jest.requireActual('../../../api/reading'), useReadingStats: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Mod = { $type: string; params: unknown[] };
const mods = (el: { props: { modifiers?: Mod[] } }) => el.props.modifiers ?? [];
const selected = (el: { props: { modifiers?: Mod[] } }) =>
  mods(el).some((m) => m.$type === 'accessibilityAddTraits' && (m.params[0] as string[]).includes('isSelected'));
const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const wrap = (el: ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{el}</SafeAreaProvider>;

const fatihah: Chapter = { id: 1, nameSimple: 'Al-Fatihah', nameArabic: 'ا', translatedName: 'T', versesCount: 7, revelationPlace: 'makkah', firstPage: 1, bismillahPre: false };
const baqarah: Chapter = { ...fatihah, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 };
const stats: ReadingStats = { ayatRead: 7, points: 100, seconds: 10, chapters: [{ chapter: 1, read: 7, lastVerse: 7, lastDate: '2026-11-10' }] };

beforeEach(() => {
  jest.clearAllMocks();
  (router.canGoBack as jest.Mock).mockReturnValue(true);
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  (useChapters as jest.Mock).mockReturnValue({ data: [fatihah, baqarah], isLoading: false, error: null, refetch: jest.fn() });
  (useReadingStats as jest.Mock).mockReturnValue({ data: stats, isLoading: false, error: null, refetch: jest.fn() });
});

describe('WordsBySurahSwift', () => {
  it('Start is disabled until a recent card is chosen, then opens the length sheet with that range', async () => {
    await render(wrap(<WordsBySurahSwift />));
    expect(screen.getByRole('button', { name: 'Start practice' }).props.accessibilityState).toMatchObject({ disabled: true });
    const card = screen.getByRole('button', { name: /^Al-Fatihah, Verses 1-7/ });
    expect(selected(card)).toBe(false);
    await fireEvent.press(card);
    expect(selected(screen.getByRole('button', { name: /^Al-Fatihah, Verses 1-7/ }))).toBe(true);
    expect(screen.getByRole('button', { name: 'Start practice' }).props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning&chapter=1&from=1&to=7');
  });

  it('puts Start in the footer, outside the scroll view, and the cards inside it', async () => {
    await render(wrap(<WordsBySurahSwift />));
    expect(within(screen.getByTestId('swift-page-footer')).getByRole('button', { name: 'Start practice' })).toBeTruthy();
    expect(within(screen.getByTestId('swift-page-scroll')).queryByRole('button', { name: 'Start practice' })).toBeNull();
    expect(within(screen.getByTestId('swift-page-scroll')).getByRole('button', { name: /^Al-Fatihah/ })).toBeTruthy();
  });

  it('the custom steppers clamp the surah, from and to', async () => {
    await render(wrap(<WordsBySurahSwift />));
    expect(screen.getByText('Surah 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Increase surah' }));
    expect(screen.getByText('Surah 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning&chapter=2&from=1&to=1');
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease surah' }));
    for (let i = 0; i < 10; i++) await fireEvent.press(screen.getByRole('button', { name: 'Increase from ayah' }));
    for (let i = 0; i < 10; i++) await fireEvent.press(screen.getByRole('button', { name: 'Decrease to ayah' }));
    expect(screen.getByText('From ayah 7')).toBeTruthy();
    expect(screen.getByText('To ayah 7')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Start practice' }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/length?mode=meaning&chapter=1&from=7&to=7');
  });

  it('the steppers stop at their ends: the first surah cannot go lower', async () => {
    await render(wrap(<WordsBySurahSwift />));
    expect(screen.getByRole('button', { name: 'Decrease surah' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('Back leaves, or goes to the Practice tab when there is no history', async () => {
    await render(wrap(<WordsBySurahSwift />));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });
});

describe('LengthSheetSwift', () => {
  it('20 words pushes the quiz with that count and the incoming params', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ mode: 'audio', chapter: '2', from: '1', to: '5' });
    await render(wrap(<LengthSheetSwift />));
    expect(screen.getByTestId('swift-sheet-scroll')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '20 words' }));
    expect(router.push).toHaveBeenCalledWith('/practice/quiz?mode=audio&count=20&chapter=2&from=1&to=5');
  });

  it('10 words works with no incoming range, defaulting the mode to meaning', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
    await render(wrap(<LengthSheetSwift />));
    await fireEvent.press(screen.getByRole('button', { name: '10 words' }));
    expect(router.push).toHaveBeenCalledWith('/practice/quiz?mode=meaning&count=10');
  });
});
