import { quranText } from '../../src/ui/QuranText';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Reflect from '../../app/session/reflect';
import RootStep from '../../app/session/root';
import Summary from '../../app/session/summary';
import { ApiError } from '../../src/api/errors';
import { localDate } from '../../src/api/dates';
import { useActiveLearnerId, useChapters, useReflection, useReflectionVerses, useVerses, useDailyPortion } from '../../src/api/queries';
import { useWordRoot } from '../../src/api/roots';
import { copy } from '../../src/copy';
import { verseHighlight } from '../../src/features/reader/highlight';
import { useVerse } from '../../src/features/reader/useVerse';
import { useSessionRoot } from '../../src/features/session/rootPick';
import { useDailySession, type StepKind } from '../../src/state/dailySession';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useDailyPortion: jest.fn(),
  useReflection: jest.fn(),
  useVerses: jest.fn(),
  useReflectionVerses: jest.fn(),
  usePrefetchReflections: jest.fn(),
  useChapters: jest.fn(),
}));
jest.mock('../../src/api/roots', () => ({
  useWordRoot: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
jest.mock('../../src/features/session/rootPick', () => ({ useSessionRoot: jest.fn() }));
jest.mock('../../src/features/reader/useVerse', () => {
  const useVerse = jest.fn();
  return { useVerse, useVerseAlone: useVerse };
});
jest.mock('../../src/ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: true, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const TODAY = localDate();
const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{el}</SafeAreaProvider>
);
const hl = verseHighlight(palette('noor', false));
const start = (kinds: StepKind[]) => useDailySession.getState().start('l1', TODAY, kinds);
const states = () => useDailySession.getState().sessionFor('l1', TODAY)!.steps.map((s) => s.state);

const portion = { from: '67:1', to: '67:3', keys: ['67:1', '67:2', '67:3'], total: 3, done: ['67:1', '67:2', '67:3'], remaining: 0 };
const ok = { isPending: false, error: null, refetch: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  // These tests pin Noor colours; Sand is the default since the redesign.
  useThemeSettings.setState({ family: 'noor' });
  useDailySession.setState({ byLearner: {} });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useDailyPortion as jest.Mock).mockReturnValue({ ...ok, data: { today: { completed: false }, portion } });
  (useSessionRoot as jest.Mock).mockReturnValue({ location: '67:1:2', verseKey: '67:1', isPending: false, unavailable: false });
  (useWordRoot as jest.Mock).mockReturnValue({
    ...ok,
    data: {
      location: '67:1:2',
      root: { letters: 'حمد', occurrences: 63, forms: 6, meaning: ['praiseworthy', 'praise'] },
      formLabel: 'noun',
      gloss: 'All praises',
    },
  });
  (useVerse as jest.Mock).mockReturnValue({
    verse: {
      verseKey: '67:1',
      words: [
        { location: '67:1:1', charType: 'word', textUthmani: 'تَبَـٰرَكَ' },
        { location: '67:1:2', charType: 'word', textUthmani: 'ٱلْحَمْدُ' },
      ],
    },
    settled: true,
    error: null,
    refetch: jest.fn(),
  });
});

describe('root step', () => {
  it('shows the ayah with the word tinted, its root, meaning and form; See all opens the root page', async () => {
    start(['root', 'reflect']);
    await render(wrap(<RootStep />));
    // The tint is on the box that holds the word.
    const ground = (text: string) => StyleSheet.flatten(screen.getByText(quranText(text)).parent!.props.style)?.backgroundColor;
    expect(ground('ٱلْحَمْدُ')).toBe(hl.word);
    expect(ground('تَبَـٰرَكَ')).toBeUndefined();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.rootMeaning(['praiseworthy', 'praise']))).toBeTruthy();
    expect(screen.getByText(copy.thisWord('noun'))).toBeTruthy();
    expect(screen.getByText('Step 1 of 2 · Root of the day')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.seeAll }));
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('حمد')}`);
  });

  it('Next completes the step and goes on to reflect', async () => {
    start(['root', 'reflect']);
    await render(wrap(<RootStep />));
    await fireEvent.press(screen.getByRole('button', { name: 'Next: Reflect' }));
    expect(states()).toEqual(['done', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/session/reflect');
  });

  it('moves on by itself when roots are unavailable, without an error', async () => {
    (useSessionRoot as jest.Mock).mockReturnValue({ location: null, verseKey: null, isPending: false, unavailable: true });
    start(['root', 'reflect']);
    await render(wrap(<RootStep />));
    expect(states()).toEqual(['done', 'todo']);
    expect(router.push).toHaveBeenCalledWith('/session/reflect');
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('moves on by itself when the word lookup fails', async () => {
    (useWordRoot as jest.Mock).mockReturnValue({ ...ok, data: undefined, error: new ApiError(0, 'offline', 'Offline') });
    start(['root', 'reflect']);
    await render(wrap(<RootStep />));
    expect(states()).toEqual(['done', 'todo']);
    expect(screen.queryByText('Offline')).toBeNull();
  });

  it('waits with a shimmer while the word is being chosen', async () => {
    (useSessionRoot as jest.Mock).mockReturnValue({ location: null, verseKey: null, isPending: true, unavailable: false });
    start(['root', 'reflect']);
    await render(wrap(<RootStep />));
    expect(router.push).not.toHaveBeenCalled();
    expect(states()).toEqual(['todo', 'todo']);
  });

  it('without a session on this step it goes back to Today', async () => {
    await render(wrap(<RootStep />));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  });
});

describe('reflect step', () => {
  const kursi = {
    verseNumber: 255,
    textUthmani: 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ',
    translations: [{ text: 'Allah - there is no deity except Him', resourceName: 'Saheeh' }],
  };
  beforeEach(() => {
    (useReflection as jest.Mock).mockReturnValue({ ...ok, data: { from: '2:255', to: '2:255' } });
    (useVerses as jest.Mock).mockReturnValue({ ...ok, data: [kursi] });
    (useReflectionVerses as jest.Mock).mockReturnValue({ ...ok, data: [kursi] });
    (useChapters as jest.Mock).mockReturnValue({ ...ok, data: [{ id: 2, nameSimple: 'Al-Baqarah' }] });
  });

  it('shows the reflection with its reference, and Next finishes the session', async () => {
    start(['reflect']);
    await render(wrap(<Reflect />));
    expect(screen.getByTestId('session-reflection-card')).toBeTruthy();
    expect(screen.getByText('ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ')).toBeTruthy();
    expect(screen.getByText(/Al-Baqarah 2:255/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.finish }));
    expect(states()).toEqual(['done']);
    expect(router.push).toHaveBeenCalledWith('/session/summary');
  });

  it('an error shows a retry, and Skip still works', async () => {
    const refetch = jest.fn();
    (useReflectionVerses as jest.Mock).mockReturnValue({ isPending: false, data: undefined, error: new ApiError(0, 'offline', 'Offline'), refetch });
    start(['reflect']);
    await render(wrap(<Reflect />));
    expect(screen.getByText(copy.errorReflection)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: copy.skip }));
    expect(states()).toEqual(['skipped']);
  });

  it('with nothing to show it moves on quietly', async () => {
    (useVerses as jest.Mock).mockReturnValue({ ...ok, data: [] });
    (useReflectionVerses as jest.Mock).mockReturnValue({ ...ok, data: [] });
    start(['reflect']);
    await render(wrap(<Reflect />));
    expect(states()).toEqual(['done']);
    expect(router.push).toHaveBeenCalledWith('/session/summary');
  });

  it('without a session on this step it goes back to Today', async () => {
    await render(wrap(<Reflect />));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  });
});

describe('summary', () => {
  it('lists each step and Done returns to Today', async () => {
    start(['read', 'review', 'root', 'reflect']);
    const s = useDailySession.getState();
    s.complete('l1', 'read');
    s.skip('l1', 'review');
    s.complete('l1', 'root');
    s.complete('l1', 'reflect');
    await render(wrap(<Summary />));
    expect(screen.getByText(copy.sessionDone)).toBeTruthy();
    expect(screen.getByTestId('session-summary-card')).toBeTruthy();
    expect(screen.getByText('Read 3 ayat')).toBeTruthy();
    expect(screen.getByText('Review: skipped')).toBeTruthy();
    expect(screen.getByText('Root of the day: done')).toBeTruthy();
    expect(screen.getByText('Reflect: done')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.sessionDoneButton }));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  });

  it('without a session it goes back to Today', async () => {
    await render(wrap(<Summary />));
    expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  });
});
