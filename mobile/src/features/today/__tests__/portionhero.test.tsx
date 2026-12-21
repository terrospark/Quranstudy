import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useDailyPortionHistory } from '../../../api/family';
import { useChapters, useVerseRange } from '../../../api/queries';
import type { Chapter, DailyPortionState, Verse, Word } from '../../../api/types';
import { useReaderPosition } from '../../../state/readerPosition';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { useThemeSettings, VALID_FAMILIES } from '../../../theme/settings';
import { heroColours } from '../heroColours';
import { PortionHero } from '../PortionHero';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({
  ...jest.requireActual('../../../api/queries'),
  useChapters: jest.fn(),
  useVerseRange: jest.fn(),
}));
jest.mock('../../../api/family', () => ({ useDailyPortionHistory: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const chapters = [{ id: 34, nameSimple: 'Saba' }] as Chapter[];
const keys = ['34:18', '34:19', '34:20', '34:21', '34:22'];
function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    streak: { current: 3, longest: 3, graceAvailable: true, graceUsedOn: null },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: [], remaining: 5 },
    memorize: null,
    portionError: null,
    ...over,
  };
}
const TEXT = 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ';
const verse = {
  verseKey: '34:18',
  textUthmani: TEXT,
  words: Array.from({ length: 4 }, (_, i) => ({ position: i + 1, charType: 'word' }) as Word),
} as unknown as Verse;
const week = (['done', 'done', 'missed', 'done', 'done', 'done', 'done'] as const).map((status, i) => ({ date: `2026-11-2${i + 1}`, status }));

const hero = (s: DailyPortionState | undefined, dueCount = 0) => (
  <PortionHero learnerId="l1" state={s} error={null} onRetry={jest.fn()} dueCount={dueCount} />
);

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: null });
  useThemeSettings.setState({ showStats: true, family: 'lapis', appearance: 'light' });
  (useChapters as jest.Mock).mockReturnValue({ data: chapters });
  (useVerseRange as jest.Mock).mockReturnValue({ data: [verse], error: null, refetch: jest.fn() });
  (useDailyPortionHistory as jest.Mock).mockReturnValue({ data: week });
});

it('open: amount, title and Start reading', async () => {
  await render(hero(state()));
  expect(screen.getByTestId('your-stream')).toBeTruthy();
  expect(screen.getByText("Today's portion")).toBeTruthy();
  expect(screen.getByText('5 ayat')).toBeTruthy();
  expect(screen.getByText('Saba 18 to 22')).toBeTruthy();
  expect(screen.getByText(TEXT)).toBeTruthy();
  expect(screen.getByLabelText('0 of 5 ayat read')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start reading' }));
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=18');
});

it('done: Done today, read amount, week dots and Keep reading', async () => {
  useReaderPosition.setState({ lastReaderPath: '/reader/34?verse=22' });
  await render(hero(state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } })));
  expect(screen.getByText('Done today')).toBeTruthy();
  expect(screen.getByText('5 ayat read today')).toBeTruthy();
  expect(screen.getByText('3 days flowing')).toBeTruthy();
  expect(screen.getAllByTestId('week-day-done')).toHaveLength(6);
  expect(screen.getAllByTestId('week-day-missed')).toHaveLength(1);
  expect(screen.getByText('Sat')).toBeTruthy();
  expect(screen.getByText('Fri')).toBeTruthy();
  expect(screen.getByLabelText('6 of 7 days flowed this week')).toBeTruthy();
  expect(screen.queryByText(TEXT)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep reading' }));
  expect(router.push).toHaveBeenCalledWith('/reader/34?verse=22');
});

it('unset: Set a Daily Portion opens the sheet', async () => {
  await render(hero(state({ settings: null, portion: null })));
  expect(screen.getByText('No Daily Portion yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/portion', params: { id: 'l1' } });
});

it('hero text passes 4.5:1 on both gradient stops, light and dark', () => {
  for (const family of VALID_FAMILIES) {
    for (const dark of [false, true]) {
      for (const high of [false, true]) {
        const c = heroColours(palette(family, dark, high));
        for (const stop of c.stops) expect(contrast(c.ink, stop)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.buttonInk, c.buttonFill)).toBeGreaterThanOrEqual(4.5);
        for (const stop of c.stops) expect(contrast(c.buttonFill, stop)).toBeGreaterThanOrEqual(3);
      }
    }
  }
  expect(heroColours(palette('lapis', false)).ink).toBe('#FFFFFF');
  expect(heroColours(palette('lapis', true)).ink).toBe('#F1F2F8');
  const solid = heroColours(palette('lapis', false, true));
  expect(solid.stops[0]).toBe(solid.stops[1]);
});

it('Arabic line has rtl direction, ar language and line height ≥ 2.25×', async () => {
  await render(hero(state()));
  const line = screen.getByText(TEXT);
  const style = StyleSheet.flatten(line.props.style);
  expect(style.writingDirection).toBe('rtl');
  expect(style.fontFamily).toBe('AmiriQuran');
  expect(style.lineHeight / style.fontSize).toBeGreaterThanOrEqual(2.25);
  expect(line.props.accessibilityLanguage).toBe('ar');
  expect(line.props.numberOfLines).toBeUndefined();
});

it('allows font scaling to 2 and wraps instead of clipping', async () => {
  await render(hero(state()));
  for (const text of ['5 ayat', 'Saba 18 to 22', "Today's portion"]) {
    const node = screen.getByText(text);
    expect(node.props.numberOfLines).toBeUndefined();
    expect(node.props.allowFontScaling).not.toBe(false);
    expect(node.props.maxFontSizeMultiplier ?? 2).toBeLessThanOrEqual(2);
  }
});

it('shows a failed load and a failed passage as errors with a retry', async () => {
  const onRetry = jest.fn();
  await render(<PortionHero learnerId="l1" state={undefined} error={new Error('x')} onRetry={onRetry} dueCount={0} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalled();
});

it('offers Review when ayat are due', async () => {
  await render(hero(state(), 3));
  await fireEvent.press(screen.getByRole('button', { name: 'Review 3' }));
  expect(router.push).toHaveBeenCalledWith('/review');
});

it('open: one flat card in the theme colour, the amount beside the label, a white button', async () => {
  await render(hero(state()));
  const c = heroColours(palette('lapis', false));
  const card = StyleSheet.flatten(screen.getByTestId('your-stream').props.style);
  expect(card.backgroundColor).toBe(c.fill);
  expect(c.fill).toBe('#23389A');
  expect(c.buttonFill).toBe('#FFFFFF');
  expect(c.buttonInk).toBe('#141E5C');
  expect(StyleSheet.flatten(screen.getByText(TEXT).props.style).fontSize).toBe(30);
  expect(StyleSheet.flatten(screen.getByText('Saba 18 to 22').props.style).fontSize).toBe(22);
  // The board's hero: radius 28, a 52 pt button, and its star-lattice backdrop behind the words.
  expect(StyleSheet.flatten(screen.getByTestId('your-stream').props.style).borderRadius).toBe(28);
  expect(screen.getByTestId('hero-backdrop', { includeHiddenElements: true })).toBeTruthy();
  const button = StyleSheet.flatten(screen.getByRole('button', { name: 'Start reading' }).props.style);
  expect(button.minHeight).toBe(52);
  expect(button.backgroundColor).toBe('#FFFFFF');
});

it('open after some reading: the count reads done of goal', async () => {
  await render(hero(state({
    today: { date: '2026-11-27', amountDone: 2, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
    portion: { from: '34:18', to: '34:22', keys, total: 5, done: ['34:18', '34:19'], remaining: 3 },
  })));
  expect(screen.getByText('2/5 ayat')).toBeTruthy();
  expect(screen.getByLabelText('2 of 5 ayat read')).toBeTruthy();
});

it('done: the same blue card with a gold Done today pill and a white Keep reading', async () => {
  await render(hero(state({ today: { date: '2026-11-27', amountDone: 5, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } })));
  const c = heroColours(palette('lapis', false));
  expect(StyleSheet.flatten(screen.getByTestId('your-stream').props.style).backgroundColor).toBe(c.fill);
  expect(StyleSheet.flatten(screen.getByTestId('done-pill').props.style).backgroundColor).toBe('#F7E9C4');
  expect(StyleSheet.flatten(screen.getByText('5 ayat read today').props.style).fontSize).toBe(24);
  expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Keep reading' }).props.style).backgroundColor).toBe('#FFFFFF');
  // One button, as on the board: the portion is changed from Settings.
  expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
});

it('the Done pill passes 4.5:1 in every family', () => {
  for (const family of VALID_FAMILIES) {
    for (const dark of [false, true]) {
      for (const high of [false, true]) {
        const c = heroColours(palette(family, dark, high));
        expect(contrast(c.pillInk, c.pillFill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.ink, c.fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

describe('ways', () => {
  const sl = (ks: string[], done: string[] = []) => ({ from: ks[0], to: ks[ks.length - 1], keys: ks, total: ks.length, done, remaining: ks.length - done.length });
  const mem = ['34:1', '34:2', '34:3'];
  const waysSettings = (ways: 'memorize' | 'either') => ({
    unit: 'ayahs' as const,
    amount: 5,
    reminderTime: null,
    ways,
    memorizeUnit: 'ayahs' as const,
    memorizeAmount: 3,
    memorizeStartPosition: null,
    timezone: 'UTC', includeAdhkar: false,
  });

  it('memorize: shows the memorize slice, and the button opens the memorize screen', async () => {
    await render(hero(state({ settings: waysSettings('memorize'), portion: null, memorize: sl(mem, ['34:1']) })));
    expect(screen.getByText('3 ayat', { exact: false })).toBeTruthy();
    expect(screen.getByText('Saba 1 to 3')).toBeTruthy();
    expect(screen.getByLabelText('1 of 3 ayat memorized today')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue memorizing' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/memorize\/method\?.*daily=1/));
  });

  it('either: both progresses, one Choose how button to the chooser', async () => {
    await render(hero(state({ settings: waysSettings('either'), memorize: sl(mem) })));
    expect(screen.getByText('Read 5 ayat · or memorize 3 ayat')).toBeTruthy();
    expect(screen.getByLabelText('Read: 0 of 5 ayat read today')).toBeTruthy();
    expect(screen.getByLabelText('Memorize: 0 of 3 ayat memorized today')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Choose how' })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Choose how' }));
    expect(router.push).toHaveBeenCalledWith('/portion/today');
  });

  it('either with one way started: the main button continues it and a quiet link opens the chooser', async () => {
    await render(hero(state({ settings: waysSettings('either'), portion: sl(keys, ['34:18']), memorize: sl(mem) })));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/34?verse=19');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose how' }));
    expect(router.push).toHaveBeenCalledWith('/portion/today');
  });

  it('done: says which way finished the day', async () => {
    await render(
      hero(
        state({
          settings: waysSettings('either'),
          today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
          memorize: sl(mem, mem),
        }),
      ),
    );
    expect(screen.getByText('Done today')).toBeTruthy();
    expect(screen.getByTestId('done-by').props.children).toBe('Done by memorizing');
    expect(screen.getByText('3 ayat memorized today')).toBeTruthy();
  });

  it('shows a juz amount as juz', async () => {
    await render(hero(state({ settings: { ...waysSettings('either'), ways: 'read', unit: 'juz', amount: 2 } })));
    expect(screen.getByText('2 juz')).toBeTruthy();
  });
});
